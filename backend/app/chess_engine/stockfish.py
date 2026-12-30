"""One shared Stockfish process: found by itself, restarted when it dies."""

import asyncio
import os
import shutil
from pathlib import Path

import chess
import chess.engine
from loguru import logger

from app.config import get_settings

USUAL_PLACES = ("/usr/games/stockfish", "/usr/local/bin/stockfish", "/opt/homebrew/bin/stockfish")


class EngineUnavailable(RuntimeError):
    """Stockfish is missing or will not start."""


class StockfishEngine:
    def __init__(self, path: str | None = None):
        self.settings = get_settings()
        self.path = path if path is not None else self.settings.stockfish_path
        self._engine: chess.engine.SimpleEngine | None = None
        self._lock = asyncio.Lock()

    def find(self) -> str | None:
        """The engine file to run, or None. A path that was set by hand is the only one tried."""
        if self.path:
            return shutil.which(self.path)
        bundled = Path(self.settings.base_dir) / "stockfish" / "stockfish"
        windows = [str(p) for p in bundled.glob("stockfish-windows*.exe")] if os.name == "nt" else []
        return next((hit for p in ("stockfish", *USUAL_PLACES, *windows) if (hit := shutil.which(p))), None)

    def _start(self) -> chess.engine.SimpleEngine:
        if self._engine is None:
            path = self.find()
            if not path:
                raise EngineUnavailable("Stockfish was not found. Install it, or set STOCKFISH_PATH.")
            try:
                engine = chess.engine.SimpleEngine.popen_uci(path, timeout=20)
            except (OSError, TimeoutError, chess.engine.EngineError) as e:
                raise EngineUnavailable(f"Stockfish at {path} did not start: {e}") from e
            wanted = {"Threads": self.settings.stockfish_threads, "Hash": self.settings.stockfish_hash_mb}
            # Some builds allow only one thread, so stay inside what this one offers.
            engine.configure({
                k: max(o.min or 0, min(v, o.max if o.max is not None else v))
                for k, v in wanted.items() if (o := engine.options.get(k))
            })
            self._engine = engine
            logger.info(f"Stockfish started: {path}")
        return self._engine

    async def analyze(self, board: chess.Board, depth: int = 18, num_lines: int = 3) -> list[chess.engine.InfoDict]:
        """Best lines first. A finished game has no lines, so ask only when moves are left."""
        if not any(board.legal_moves):
            return []
        async with self._lock:
            return await asyncio.to_thread(self._analyze, board.copy(), depth, num_lines)

    def _analyze(self, board, depth, num_lines):
        limit = chess.engine.Limit(depth=depth, time=self.settings.stockfish_time_limit)
        for attempt in (1, 2):
            engine = self._start()
            try:
                return engine.analyse(board, limit, multipv=num_lines)
            except (chess.engine.EngineError, TimeoutError) as e:
                logger.warning(f"Stockfish stopped working ({e or type(e).__name__}), starting it again")
                self.close()
                if attempt == 2:
                    raise EngineUnavailable("Stockfish keeps stopping") from e

    def close(self):
        engine, self._engine = self._engine, None
        if engine:
            try:
                engine.close()
            except Exception as e:  # it is going away either way
                logger.debug(f"While closing Stockfish: {e}")


_shared: StockfishEngine | None = None


def get_shared_engine() -> StockfishEngine:
    """The one engine every route uses, so that only one process runs."""
    global _shared
    if _shared is None:
        _shared = StockfishEngine()
    return _shared


async def shutdown_engine():
    global _shared
    if _shared is not None:
        await asyncio.to_thread(_shared.close)
        _shared = None
