"""Vision API: reads a chess position from a picture."""

import base64
import binascii
import time

import numpy as np
from fastapi import APIRouter, File, HTTPException, Query, UploadFile

from app.cv.pipeline import CVPipeline
from app.models.schemas import Base64ImageRequest, BoardDetectionResponse

router = APIRouter()
cv_pipeline = CVPipeline()

MAX_UPLOAD_SIZE = 10 * 1024 * 1024
TOO_LARGE = f"Image too large. Maximum size: {MAX_UPLOAD_SIZE // (1024 * 1024)} MB"


async def _read(data: bytes, turn: str) -> BoardDetectionResponse:
    if not data:
        raise HTTPException(400, "The image is empty")
    if len(data) > MAX_UPLOAD_SIZE:
        raise HTTPException(413, TOO_LARGE)
    start = time.perf_counter()
    result = await cv_pipeline.process_image(np.frombuffer(data, np.uint8), turn)
    return BoardDetectionResponse(**result, processing_time_ms=round((time.perf_counter() - start) * 1000, 1))


@router.post("/detect", response_model=BoardDetectionResponse)
async def detect_board(file: UploadFile = File(...), turn: str = Query("w", pattern="^[wb]$")):
    """Reads the board in an uploaded picture."""
    if file.content_type not in ("image/png", "image/jpeg", "image/webp", "image/bmp"):
        raise HTTPException(400, "Unsupported image format. Use PNG, JPEG, WebP or BMP.")
    if file.size and file.size > MAX_UPLOAD_SIZE:
        raise HTTPException(413, TOO_LARGE)
    return await _read(await file.read(), turn)


@router.post("/detect-base64", response_model=BoardDetectionResponse)
async def detect_board_base64(request: Base64ImageRequest):
    """The same, for a picture sent as base64 (a data: URL works too)."""
    return await _read(decode_image(request.image), request.turn)


def decode_image(text: str) -> bytes:
    try:
        return base64.b64decode(text.split(",", 1)[-1], validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(400, "The image is not valid base64")
