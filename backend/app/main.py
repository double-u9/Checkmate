"""FastAPI application entry point."""

import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from loguru import logger

from app.api.routes import analysis, games, profiles, vision, websocket
from app.chess_engine.stockfish import get_shared_engine, shutdown_engine
from app.config import get_settings
from app.db.session import init_db
from app.utils.rate_limit import RateLimiter

settings = get_settings()

logger.remove()
logger.add(
    sys.stderr,
    format="{time:YYYY-MM-DD HH:mm:ss} | {level: <8} | {name}:{line} - {message}",
    level="DEBUG" if settings.debug else "INFO",
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    found = get_shared_engine().find()
    logger.info(f"Stockfish: {found or 'not found, analysis will answer 503'}")
    yield
    await shutdown_engine()


app = FastAPI(
    title="Checkmate API",
    description="Position analysis, move ratings, board reading and playing-style profiles",
    version="2.0.0",
    lifespan=lifespan,
)

limiter = RateLimiter(settings.rate_limit_requests, settings.rate_limit_window)


def client_of(request: Request) -> str:
    if settings.trust_proxy and (forwarded := request.headers.get("x-forwarded-for")):
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    # A preflight carries no work, and refusing it shows up in the browser as a CORS error.
    if request.method != "OPTIONS" and request.url.path != "/health":
        if wait := limiter.retry_after(client_of(request)):
            return JSONResponse(
                status_code=429,
                content={"detail": f"Too many requests. Try again in {wait} seconds."},
                headers={"Retry-After": str(wait)},
            )
    return await call_next(request)


# Added last so that it also covers the limiter's answers. No cookies are used, so no
# credentials are allowed; "*" together with credentials would let any page act for a visitor.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["*"],
)

app.include_router(vision.router, prefix="/api/v1/vision", tags=["Vision"])
app.include_router(analysis.router, prefix="/api/v1/analysis", tags=["Analysis"])
app.include_router(games.router, prefix="/api/v1/games", tags=["Games"])
app.include_router(profiles.router, prefix="/api/v1/profiles", tags=["Profiles"])
app.include_router(websocket.router, prefix="/ws", tags=["WebSocket"])


@app.get("/health")
async def health():
    return {"status": "ok", "engine": get_shared_engine().find() is not None, "version": app.version}
