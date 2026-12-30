"""WebSocket API: reads and analyses the board in a stream of camera frames.

The client may send frames as fast as it likes. Only the newest one is kept, so a slow
analysis never leaves a queue of old pictures behind.
"""

import asyncio
import json
import time

import numpy as np
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from loguru import logger

from app.api.routes.vision import cv_pipeline, decode_image
from app.chess_engine.analyzer import ChessAnalyzer
from app.chess_engine.stockfish import EngineUnavailable
from app.config import get_settings

router = APIRouter()
analyzer = ChessAnalyzer()
MAX_MESSAGE = 5 * 1024 * 1024


def error(text: str) -> dict:
    return {"type": "error", "message": text}


async def analyse_frame(image: str, turn: str, last_fen: str | None) -> tuple[dict, str | None]:
    """The answer to one frame, and the position to compare the next one with."""
    start = time.perf_counter()
    board = await cv_pipeline.process_image(np.frombuffer(decode_image(image), np.uint8), turn)
    if not board["board_detected"]:
        return {"type": "no_board", "message": board["problem"]}, last_fen
    fen = board["fen"]
    if fen == last_fen:
        return {"type": "no_change", "fen": fen}, fen
    if board["problem"]:
        return {"type": "unclear", "fen": fen, "message": board["problem"]}, last_fen
    result = await analyzer.analyze_position(fen=fen, depth=15, num_lines=3)
    return {
        "type": "analysis",
        "fen": fen,
        "confidence": board["confidence"],
        "evaluation": result.evaluation,
        "mate_in": result.mate_in,
        "best_move": result.best_move.move_san if result.best_move else None,
        "explanation": result.explanation,
        "threats": [t.model_dump() for t in result.threats],
        "heatmap": result.heatmap,
        "processing_time_ms": round((time.perf_counter() - start) * 1000, 1),
    }, fen


@router.websocket("/live")
async def live_analysis(socket: WebSocket):
    # Browsers do not apply CORS to WebSockets, so the page's address is checked here.
    origin = socket.headers.get("origin")
    if origin and origin not in get_settings().origins and origin.split("//")[-1] != socket.headers.get("host"):
        await socket.close(code=1008)
        return
    await socket.accept()
    newest: asyncio.Queue[tuple[str, str]] = asyncio.Queue(maxsize=1)
    sending = asyncio.Lock()

    async def send(data: dict):
        async with sending:
            await socket.send_json(data)

    async def work():
        last_fen = None
        while True:
            image, turn = await newest.get()
            try:
                answer, last_fen = await analyse_frame(image, turn, last_fen)
            except HTTPException as e:
                answer = error(e.detail)
            except (ValueError, EngineUnavailable) as e:
                answer = error(str(e))
            except Exception:
                logger.exception("A frame could not be processed")
                answer = error("This frame could not be processed")
            await send(answer)

    worker = asyncio.create_task(work())
    try:
        while True:
            text = await socket.receive_text()
            if len(text) > MAX_MESSAGE:
                await send(error(f"Frame too large. Maximum: {MAX_MESSAGE // (1024 * 1024)} MB"))
                continue
            try:
                msg = json.loads(text)
            except json.JSONDecodeError:
                msg = None
            if not isinstance(msg, dict) or msg.get("type") != "frame" or not isinstance(msg.get("data"), str):
                await send(error('Send {"type": "frame", "data": "<base64 image>"}'))
                continue
            if newest.full():
                newest.get_nowait()
            newest.put_nowait((msg["data"], "b" if msg.get("turn") == "b" else "w"))
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        worker.cancel()
