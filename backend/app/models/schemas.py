"""Pydantic schemas for API request/response validation."""

from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from datetime import datetime
from uuid import UUID


# ─── Vision Schemas ───────────────────────────────────────────────

class BoardDetectionResponse(BaseModel):
    """Response from the CV board detection pipeline."""
    fen: str
    confidence: float
    board_detected: bool
    squares: Optional[list[dict]] = None
    flipped: bool = False  # the picture showed Black at the bottom
    problem: Optional[str] = None  # why the position cannot be played on
    corners: Optional[list[list[float]]] = None
    processing_time_ms: float


class Base64ImageRequest(BaseModel):
    """Request containing a base64-encoded image."""
    turn: str = Field(default="w", pattern="^[wb]$")
    image: str = Field(..., max_length=15_000_000, description="Base64-encoded image data (max ~10MB)")



# ─── Analysis Schemas ─────────────────────────────────────────────

class PositionAnalysisRequest(BaseModel):
    """Request to analyze a chess position."""
    fen: str
    depth: int = Field(default=20, ge=1, le=30)
    num_lines: int = Field(default=3, ge=1, le=5)


class MoveEvaluation(BaseModel):
    """Evaluation of a single move."""
    move_uci: str
    move_san: str
    score: float
    mate_in: Optional[int] = None
    is_best: bool = False
    classification: Optional[str] = None


class ThreatInfo(BaseModel):
    """Information about a tactical threat."""
    type: str  # fork, pin, skewer, discovered_attack, mate_threat, hanging_piece
    description: str
    severity: str  # low, medium, high, critical
    squares: list[str]


class AnalysisResponse(BaseModel):
    """Full analysis response for a position."""
    fen: str
    evaluation: float
    mate_in: Optional[int] = None
    best_move: Optional[MoveEvaluation] = None  # none once the game is over
    top_lines: list[list[MoveEvaluation]]
    threats: list[ThreatInfo]
    explanation: str
    strategic_themes: list[str]
    position_type: str  # opening, middlegame, endgame
    heatmap: Optional[list[list[float]]] = None


class ExplanationRequest(BaseModel):
    """Request for a move explanation."""
    fen: str
    move_uci: str
    depth: int = Field(default=20, ge=1, le=30)
    previous_fen: Optional[str] = None  # the position before the opponent's last move
    previous_move_uci: Optional[str] = None  # with it, Miss and recaptures can be told apart


class ExplanationResponse(BaseModel):
    """Human-readable move explanation."""
    move_san: str
    evaluation_before: float
    evaluation_after: float
    explanation: str
    tactical_motifs: list[str]
    strategic_ideas: list[str]
    classification: str  # one of the twelve in chess_engine/ratings.py
    win_chance_lost: float
    accuracy: float
    best_move_san: Optional[str] = None


# ─── Game Schemas ─────────────────────────────────────────────────

class GameCreate(BaseModel):
    """Create a new game."""
    white_name: str = Field(default="White", max_length=255)
    black_name: str = Field(default="Black", max_length=255)
    source: str = Field(default="manual", max_length=50)


class GameResponse(BaseModel):
    """Game information."""
    id: UUID
    white_name: str
    black_name: str
    result: Optional[str] = None
    pgn: Optional[str] = None
    opening_eco: Optional[str] = None
    opening_name: Optional[str] = None
    source: str
    created_at: datetime
    move_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class AddMoveRequest(BaseModel):
    """The next move of a game, in UCI or SAN. The position comes from the game itself."""
    move_uci: Optional[str] = None
    move_san: Optional[str] = None


# ─── Profile Schemas ──────────────────────────────────────────────

class ProfileAnalysisRequest(BaseModel):
    """Request to analyze an opponent's profile from move history."""
    player_name: str = Field(min_length=1, max_length=255)
    pgn_games: list[str] = Field(min_length=1, max_length=500)


class ProfileResponse(BaseModel):
    """Opponent profile response."""
    id: UUID
    player_name: str
    style: Optional[str] = None
    aggression_score: Optional[float] = None
    risk_tolerance: Optional[float] = None
    tactical_preference: Optional[float] = None
    positional_preference: Optional[float] = None
    endgame_skill: Optional[float] = None
    opening_stats: Optional[dict] = None
    psychological_profile: Optional[dict] = None
    total_games_analyzed: int
    avg_centipawn_loss: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)
