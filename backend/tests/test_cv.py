"""Tests for reading a board from a picture."""

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from app.cv.fen_generator import FENGenerator
from app.cv.pipeline import CVPipeline
from app.cv.reader import find_board

START = "rnbqkbnrpppppppp" + "." * 32 + "PPPPPPPPRNBQKBNR"
PICTURES = Path(__file__).parent / "shared" / "boards"


class TestFENGenerator:
    gen = FENGenerator()

    def test_starting_position(self):
        assert self.gen.generate(list(START)) == "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"

    def test_black_to_move(self):
        assert self.gen.generate(list(START), "b").split()[1] == "b"

    def test_castling_needs_king_and_rook_at_home(self):
        squares = list(START)
        squares[63], squares[4], squares[12] = ".", "p", "k"
        assert self.gen.generate(squares).split()[2] == "Q"

    def test_wrong_size_is_refused(self):
        with pytest.raises(ValueError):
            self.gen.generate(["."] * 63)

    def test_no_king_is_invented(self):
        fen = self.gen.generate(["."] * 64)
        assert fen.startswith("8/8/8/8/8/8/8/8")
        assert self.gen.problem(fen) == "White has no king"

    @pytest.mark.parametrize("fen", [
        "not a position",
        "k6P/8/8/8/8/8/8/K7 w - - 0 1",
        "k7/8/8/8/8/8/8/K6r b - - 0 1",
    ])
    def test_impossible_positions(self, fen):
        assert not self.gen.validate(fen)


class TestFindBoard:
    def test_nothing_in_noise(self):
        noise = np.random.default_rng(1).random((300, 400), np.float32)
        corners, score = find_board(noise)
        assert corners is None or score < 0.75

    def test_tilted_board(self):
        """Checks the corners themselves, not only that something was found."""
        n = 40
        flat = np.full((10 * n, 10 * n), 0.35, np.float32)
        for r in range(8):
            for c in range(8):
                flat[(r + 1) * n:(r + 2) * n, (c + 1) * n:(c + 2) * n] = 0.85 if (r + c) % 2 == 0 else 0.5
        inner = np.float32([[n, n], [9 * n, n], [9 * n, 9 * n], [n, 9 * n]])
        there = np.float32([[90, 60], [420, 95], [400, 430], [60, 390]])
        photo = cv2.warpPerspective(flat, cv2.getPerspectiveTransform(inner, there), (480, 480), borderValue=0.35)
        corners, score = find_board(photo)
        assert score >= 0.75
        assert np.abs(np.asarray(corners) - there).max() < 0.25 * n


class TestPipeline:
    def test_a_small_file_that_unpacks_into_a_huge_picture_is_refused(self):
        data = cv2.imencode(".png", np.zeros((9000, 9000), np.uint8))[1]
        assert len(data) < 1_000_000
        assert "not a picture we can open" in CVPipeline().read(data)["problem"]

    def test_not_a_picture(self):
        result = CVPipeline().read(np.frombuffer(b"hello", np.uint8))
        assert not result["board_detected"] and result["fen"] == "" and "not a picture" in result["problem"]

    @pytest.mark.parametrize("case", json.loads((PICTURES / "truth.json").read_text()), ids=str)
    def test_reads_whole_boards(self, case):
        data = np.fromfile(PICTURES / case["file"], np.uint8)
        result = CVPipeline().read(data)
        assert result["board_detected"]
        assert result["fen"].split()[0] == case["fen"].split()[0]
