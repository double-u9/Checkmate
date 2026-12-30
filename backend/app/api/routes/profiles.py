"""Profiles API — Opponent profiling and analysis."""

import asyncio
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.models.database import Profile
from app.models.schemas import ProfileAnalysisRequest, ProfileResponse
from app.ai.opponent_profiler import OpponentProfiler

router = APIRouter()
profiler = OpponentProfiler()


@router.post("/analyze", response_model=ProfileResponse)
async def analyze_opponent(request: ProfileAnalysisRequest, db: AsyncSession = Depends(get_db)):
    """Describes a playing style from the games in this request.

    Sending games again replaces the earlier profile, so nothing is counted twice.
    """
    name = request.player_name.strip()
    data = await asyncio.to_thread(profiler.analyze_games, name, request.pgn_games)
    if not data["total_games_analyzed"]:
        raise HTTPException(status_code=422, detail=f'None of these games was played by "{name}"')
    profile = await db.scalar(select(Profile).where(Profile.player_name == name))
    if profile is None:
        profile = Profile(player_name=name)
        db.add(profile)
    for key, value in data.items():
        setattr(profile, key, value)
    await db.commit()
    await db.refresh(profile)
    return ProfileResponse.model_validate(profile)


@router.get("/{profile_id}", response_model=ProfileResponse)
async def get_profile(profile_id: UUID, db: AsyncSession = Depends(get_db)):
    """Get an opponent profile by ID."""
    result = await db.execute(select(Profile).where(Profile.id == str(profile_id)))
    profile = result.scalar_one_or_none()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return ProfileResponse.model_validate(profile)
