"""Named openings, from the same table the web app uses (lichess chess-openings, CC0)."""

import json
from functools import lru_cache

from app.config import get_settings


@lru_cache
def _table() -> dict[str, list[str]]:
    base = get_settings().base_dir
    for path in (base / "data" / "openings.json", base.parent / "frontend" / "public" / "data" / "openings.json"):
        if path.exists():
            return json.loads(path.read_text("utf-8"))
    return {}


def opening_of(fen: str) -> tuple[str, str] | None:
    """(ECO code, name) of a position, or None."""
    hit = _table().get(" ".join(fen.split(" ")[:2]))
    return (hit[0], hit[1]) if hit else None
