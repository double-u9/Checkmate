"""Games API: a game is a list of legal moves, and every other thing about it follows from them."""

from uuid import UUID

import chess
import chess.pgn
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.chess_engine.analyzer import ChessAnalyzer
from app.chess_engine.openings import opening_of
from app.chess_engine.stockfish import EngineUnavailable
from app.db.session import get_db
from app.models.database import Game, Position
from app.models.schemas import AddMoveRequest, GameCreate, GameResponse

router = APIRouter()
analyzer = ChessAnalyzer()


async def _load(game_id: UUID, db: AsyncSession) -> tuple[Game, list[Position], chess.Board]:
    game = await db.get(Game, str(game_id))
    if not game:
        raise HTTPException(404, "Game not found")
    rows = await db.scalars(select(Position).where(Position.game_id == game.id).order_by(Position.move_number))
    moves = list(rows)
    board = chess.Board()
    for m in moves:
        board.push_uci(m.move_uci)
    return game, moves, board


def _pgn(game: Game, board: chess.Board) -> str:
    out = chess.pgn.Game.from_board(board)
    out.headers.update({
        "Event": "Checkmate analysis", "Site": "?", "Date": game.created_at.strftime("%Y.%m.%d"), "Round": "?",
        "White": game.white_name, "Black": game.black_name, "Result": game.result or "*",
    })
    if game.opening_eco:
        out.headers["ECO"], out.headers["Opening"] = game.opening_eco, game.opening_name
    return str(out)


def _response(game: Game, count: int) -> GameResponse:
    return GameResponse(**{k: getattr(game, k) for k in GameResponse.model_fields if k != "move_count"}, move_count=count)


@router.post("/", response_model=GameResponse)
async def create_game(game: GameCreate, db: AsyncSession = Depends(get_db)):
    row = Game(**game.model_dump(), result="*")
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return _response(row, 0)


@router.get("/{game_id}", response_model=GameResponse)
async def get_game(game_id: UUID, db: AsyncSession = Depends(get_db)):
    game, moves, _ = await _load(game_id, db)
    return _response(game, len(moves))


@router.put("/{game_id}/moves")
async def add_move(game_id: UUID, request: AddMoveRequest, db: AsyncSession = Depends(get_db)):
    """Plays the next move and analyses the position it leads to."""
    game, moves, board = await _load(game_id, db)
    try:
        if request.move_uci:
            move = board.parse_uci(request.move_uci)
        elif request.move_san:
            move = board.parse_san(request.move_san)
        else:
            raise HTTPException(400, "Send move_uci or move_san")
    except ValueError:
        raise HTTPException(400, f"{request.move_uci or request.move_san} is not a legal move here")

    san = board.san(move)
    board.push(move)
    try:
        analysis = await analyzer.analyze_position(fen=board.fen(), depth=18, num_lines=3)
    except EngineUnavailable:
        analysis = None  # the move still counts
    db.add(Position(
        game_id=game.id,
        move_number=len(moves) + 1,
        fen=board.fen(),
        move_uci=move.uci(),
        move_san=san,
        evaluation=analysis.evaluation if analysis else None,
        best_move=analysis.best_move.move_san if analysis and analysis.best_move else None,
        explanation=analysis.explanation if analysis else None,
    ))
    if opening := opening_of(board.fen()):
        game.opening_eco, game.opening_name = opening
    game.result = board.result(claim_draw=False)
    game.pgn = _pgn(game, board)
    await db.commit()
    return {"status": "ok", "move_number": len(moves) + 1, "result": game.result, "analysis": analysis}


@router.get("/{game_id}/pgn")
async def export_pgn(game_id: UUID, db: AsyncSession = Depends(get_db)):
    game, _, board = await _load(game_id, db)
    return {"pgn": _pgn(game, board)}
