"""Tests for the HTTP and WebSocket routes, the engine wrapper and the rate limiter."""

import base64
import os
import sys
from pathlib import Path

import chess
import chess.engine
import pytest
from fastapi.testclient import TestClient

from app import main
from app.chess_engine import stockfish
from app.chess_engine.stockfish import EngineUnavailable, StockfishEngine
from app.utils.rate_limit import RateLimiter

BOARDS = Path(__file__).parent / "shared" / "boards"
START = chess.STARTING_FEN


@pytest.fixture
def no_engine(monkeypatch):
    monkeypatch.setattr(stockfish, "_shared", StockfishEngine("/nowhere/stockfish"))


@pytest.fixture
def client(no_engine, monkeypatch):
    monkeypatch.setattr(main, "limiter", RateLimiter(1000, 60))
    with TestClient(main.app) as c:
        yield c


class TestGames:
    def play(self, client, *moves):
        game = client.post("/api/v1/games/", json={"white_name": "Ada", "black_name": "Bo"}).json()
        return game["id"], [client.put(f"/api/v1/games/{game['id']}/moves", json={"move_san": m}) for m in moves]

    def test_pgn_holds_the_moves(self, client):
        game_id, answers = self.play(client, "f3", "e5", "g4", "Qh4#")
        assert [a.status_code for a in answers] == [200] * 4
        pgn = client.get(f"/api/v1/games/{game_id}/pgn").json()["pgn"]
        assert "1. f3 e5 2. g4 Qh4# 0-1" in pgn and '[White "Ada"]' in pgn
        assert client.get(f"/api/v1/games/{game_id}").json()["move_count"] == 4

    def test_illegal_moves_are_refused(self, client):
        game_id, answers = self.play(client, "e4", "e4")
        assert answers[1].status_code == 400
        assert client.get(f"/api/v1/games/{game_id}").json()["move_count"] == 1

    def test_unknown_game(self, client):
        assert client.get("/api/v1/games/00000000-0000-0000-0000-000000000000").status_code == 404


class TestAnalysis:
    def test_missing_engine_is_a_503(self, client):
        assert client.get("/health").json()["engine"] is False
        assert client.post("/api/v1/analysis/position", json={"fen": START}).status_code == 503

    def test_bad_position_is_a_400(self, client):
        r = client.post("/api/v1/analysis/position", json={"fen": "8/8/8/8/8/8/8/K7 w - - 0 1"})
        assert r.status_code == 400 and r.json()["detail"] == "Black has no king"


class TestProfiles:
    PGN = '[White "Ada"]\n[Black "Bo"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 1-0'

    def test_the_same_games_are_not_counted_twice(self, client):
        ask = {"player_name": "Ada", "pgn_games": [self.PGN]}
        first, second = (client.post("/api/v1/profiles/analyze", json=ask).json() for _ in range(2))
        assert first["id"] == second["id"] and second["total_games_analyzed"] == 1

    def test_unknown_player(self, client):
        r = client.post("/api/v1/profiles/analyze", json={"player_name": "Cy", "pgn_games": [self.PGN]})
        assert r.status_code == 422


class TestVision:
    def test_upload(self, client):
        picture = sorted(BOARDS.glob("*.jpg"))[0]
        r = client.post("/api/v1/vision/detect", files={"file": (picture.name, picture.read_bytes(), "image/jpeg")})
        assert r.status_code == 200 and r.json()["board_detected"]

    def test_not_base64(self, client):
        assert client.post("/api/v1/vision/detect-base64", json={"image": "!!!"}).status_code == 400

    def test_wrong_type(self, client):
        r = client.post("/api/v1/vision/detect", files={"file": ("a.txt", b"x", "text/plain")})
        assert r.status_code == 400


class TestLive:
    def test_answers(self, client):
        with client.websocket_connect("/ws/live") as ws:
            ws.send_text("hello")
            assert ws.receive_json()["type"] == "error"
            ws.send_json({"type": "frame", "data": base64.b64encode(b"not a picture").decode()})
            assert ws.receive_json()["type"] == "no_board"

    def test_other_pages_are_refused(self, client):
        with pytest.raises(Exception), client.websocket_connect("/ws/live", headers={"origin": "https://evil.example"}):
            pass


class TestCors:
    def ask(self, client, origin):
        return client.options("/health", headers={"origin": origin, "access-control-request-method": "GET"}).headers

    def test_only_listed_pages(self, client):
        assert self.ask(client, "http://localhost:3000")["access-control-allow-origin"] == "http://localhost:3000"
        assert "access-control-allow-origin" not in self.ask(client, "https://evil.example")
        assert "access-control-allow-credentials" not in self.ask(client, "http://localhost:3000")


class TestRateLimiter:
    def test_waits_then_lets_through(self):
        now = [0.0]
        limiter = RateLimiter(2, 60, clock=lambda: now[0])
        assert [limiter.retry_after("a") for _ in range(2)] == [0, 0]
        assert limiter.retry_after("a") > 0 and limiter.retry_after("b") == 0
        now[0] = 61
        assert limiter.retry_after("a") == 0

    def test_forgets_old_visitors(self):
        now = [0.0]
        limiter = RateLimiter(2, 60, clock=lambda: now[0])
        for i in range(500):
            limiter.retry_after(str(i))
        now[0] = 200
        limiter.retry_after("new")
        assert len(limiter.hits) == 1

    def test_middleware(self, no_engine, monkeypatch):
        monkeypatch.setattr(main, "limiter", RateLimiter(1, 60))
        with TestClient(main.app) as c:
            codes = [c.get("/openapi.json").status_code for _ in range(2)]
            assert codes == [200, 429]
            assert c.get("/health").status_code == 200


# A tiny engine that speaks just enough UCI, and dies on its first search when told to.
FAKE = """#!{python}
import os, sys
for line in sys.stdin:
    line = line.strip()
    if line == "uci": print("id name Fake\\noption name Threads type spin default 1 min 1 max 1\\nuciok", flush=True)
    elif line == "isready": print("readyok", flush=True)
    elif line.startswith("go"):
        if not os.path.exists({flag!r}):
            open({flag!r}, "w").close(); os._exit(1)
        print("info depth 1 multipv 1 score cp 30 pv e2e4\\nbestmove e2e4", flush=True)
    elif line == "quit": break
"""


@pytest.mark.skipif(os.name == "nt", reason="needs an executable script")
class TestEngine:
    @pytest.mark.asyncio
    async def test_starts_again_after_a_crash(self, tmp_path):
        script = tmp_path / "engine"
        script.write_text(FAKE.format(python=sys.executable, flag=str(tmp_path / "crashed")))
        script.chmod(0o755)
        engine = StockfishEngine(str(script))
        try:
            lines = await engine.analyze(chess.Board(), depth=1, num_lines=1)
            assert (tmp_path / "crashed").exists() and lines[0]["pv"][0].uci() == "e2e4"
        finally:
            engine.close()

    @pytest.mark.asyncio
    async def test_missing(self):
        with pytest.raises(EngineUnavailable):
            await StockfishEngine("/nowhere/stockfish").analyze(chess.Board(), depth=1)
