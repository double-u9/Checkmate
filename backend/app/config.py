"""Application configuration, from environment variables or a .env file."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Off unless asked for: debug logs every SQL statement.
    debug: bool = False

    # Empty means: look for `stockfish` on the PATH and in the usual places.
    stockfish_path: str = ""
    stockfish_threads: int = 2
    stockfish_hash_mb: int = 128
    # Longest search for one position, in seconds, whatever depth was asked for.
    stockfish_time_limit: float = 20.0

    database_url: str = "sqlite+aiosqlite:///./checkmate.db"

    # How board-like a picture must be before it is read (0 to 1).
    cv_confidence_threshold: float = 0.75

    # Web pages that may call this API, separated by commas.
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    # Set to true only behind a proxy you run, which sets X-Forwarded-For itself.
    trust_proxy: bool = False
    rate_limit_requests: int = 60
    rate_limit_window: int = 60

    base_dir: Path = Path(__file__).resolve().parent.parent

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


@lru_cache()
def get_settings() -> Settings:
    return Settings()
