"""Picture in, position out."""

import asyncio
import os

# A small file can unpack into a huge picture, so opening one is refused above 40 million pixels. OpenCV reads this once, when it is loaded.
os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(40_000_000))

import cv2  # noqa: E402
import numpy as np

from app.config import get_settings
from app.cv.fen_generator import FENGenerator
from app.cv.reader import SquareReader, find_board, straighten, to_reading

NOTHING = {"fen": "", "confidence": 0.0, "board_detected": False, "squares": None, "problem": "No chess board found"}


class CVPipeline:
    def __init__(self):
        self.reader = SquareReader()
        self.fen_gen = FENGenerator()
        self.min_score = get_settings().cv_confidence_threshold

    async def process_image(self, data: np.ndarray, turn: str = "w") -> dict:
        """`data` holds the bytes of an image file."""
        return await asyncio.to_thread(self.read, data, turn)

    def read(self, data: np.ndarray, turn: str = "w") -> dict:
        try:
            image = cv2.imdecode(data, cv2.IMREAD_GRAYSCALE) if len(data) else None
        except cv2.error:
            image = None
        if image is None:
            return {**NOTHING, "problem": "This file is not a picture we can open"}
        gray = image.astype(np.float32) / 255
        corners, score = find_board(gray)
        if corners is None or score < self.min_score:
            return dict(NOTHING)
        letters, sure, flipped = to_reading(self.reader.chances(straighten(gray, corners)))
        fen = self.fen_gen.generate(letters, turn)
        pieces = [i for i in range(64) if letters[i] != "."]
        return {
            "fen": fen,
            # The least certain piece decides: a wrong piece ruins the position.
            "confidence": round(min((sure[i] for i in pieces), default=0.0), 3),
            "board_detected": True,
            "flipped": flipped,
            "problem": self.fen_gen.problem(fen),
            "corners": [[round(float(v), 1) for v in c] for c in corners],
            "squares": [
                {"square": f"{'abcdefgh'[i % 8]}{8 - i // 8}", "piece": letters[i], "confidence": round(sure[i], 3)}
                for i in pieces
            ],
        }
