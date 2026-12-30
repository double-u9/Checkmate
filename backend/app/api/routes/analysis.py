"""Analysis API — Chess position analysis and move explanations."""

from fastapi import APIRouter, HTTPException
from loguru import logger

from app.models.schemas import (
    PositionAnalysisRequest,
    AnalysisResponse,
    ExplanationRequest,
    ExplanationResponse,
)
from app.chess_engine.analyzer import ChessAnalyzer
from app.chess_engine.stockfish import EngineUnavailable
from app.ai.explainer import MoveExplainer

router = APIRouter()
analyzer = ChessAnalyzer()
explainer = MoveExplainer()


@router.post("/position", response_model=AnalysisResponse)
async def analyze_position(request: PositionAnalysisRequest):
    """Analyze a chess position given a FEN string."""
    try:
        result = await analyzer.analyze_position(
            fen=request.fen,
            depth=request.depth,
            num_lines=request.num_lines,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EngineUnavailable as e:
        logger.error(e)
        raise HTTPException(status_code=503, detail="The chess engine is not available right now")


@router.post("/explain", response_model=ExplanationResponse)
async def explain_move(request: ExplanationRequest):
    """Get a human-readable explanation of why a move is good or bad."""
    try:
        result = await explainer.explain_move(
            fen=request.fen,
            move_uci=request.move_uci,
            depth=request.depth,
            previous_fen=request.previous_fen,
            previous_move_uci=request.previous_move_uci,
        )
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except EngineUnavailable as e:
        logger.error(e)
        raise HTTPException(status_code=503, detail="The chess engine is not available right now")
