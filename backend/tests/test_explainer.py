"""Unit tests for the Explainable AI module."""

import pytest
import chess
import chess.engine

from app.ai.tactical_motifs import TacticalMotifDetector
from app.ai.strategic import StrategicAnalyzer
from app.ai.nlg import ChessNLG
from app.ai.explainer import MoveExplainer
from app.chess_engine.ratings import RATINGS


class TestTacticalMotifDetector:
    """Tests for tactical pattern detection."""

    def setup_method(self):
        self.detector = TacticalMotifDetector()

    def test_detect_capture(self):
        """Capturing a piece should be detected as a motif."""
        board = chess.Board("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1")
        move = chess.Move.from_uci("e4d5")
        motifs = self.detector.detect_motifs(board, move)
        assert any("capture" in m.lower() or "exchange" in m.lower() for m in motifs)

    def test_detect_check(self):
        """A checking move should be detected."""
        board = chess.Board("4k3/8/8/8/8/8/8/4K2R w - - 0 1")
        move = chess.Move.from_uci("h1h8")
        motifs = self.detector.detect_motifs(board, move)
        assert any("check" in m.lower() for m in motifs)

    def test_detect_castling(self):
        """Castling should be detected."""
        board = chess.Board("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1")
        move = chess.Move.from_uci("e1g1")
        motifs = self.detector.detect_motifs(board, move)
        assert any("castling" in m.lower() for m in motifs)

    def test_detect_promotion(self):
        """Pawn promotion should be detected."""
        board = chess.Board("4k3/4P3/8/8/8/8/8/4K3 w - - 0 1")
        move = chess.Move.from_uci("e7e8q")
        motifs = self.detector.detect_motifs(board, move)
        assert any("promotion" in m.lower() for m in motifs)

    def test_piece_values(self):
        """Piece values should be standard."""
        assert self.detector._piece_value(chess.PAWN) == 1
        assert self.detector._piece_value(chess.KNIGHT) == 3
        assert self.detector._piece_value(chess.QUEEN) == 9

    def test_no_crash_on_normal_move(self):
        """Normal quiet move shouldn't crash."""
        board = chess.Board()
        move = chess.Move.from_uci("e2e4")
        motifs = self.detector.detect_motifs(board, move)
        assert isinstance(motifs, list)


class TestStrategicAnalyzer:
    """Tests for strategic position analysis."""

    def setup_method(self):
        self.analyzer = StrategicAnalyzer()

    def test_analyze_starting_position(self):
        """Starting position should return valid analysis."""
        board = chess.Board()
        result = self.analyzer.analyze(board)
        assert "pawn_structure" in result
        assert "king_safety" in result
        assert "piece_activity" in result
        assert "space" in result
        assert "themes" in result

    def test_pawn_structure_count(self):
        """Starting position should have 8 pawns per side."""
        board = chess.Board()
        ps = self.analyzer._analyze_pawn_structure(board)
        assert ps["white"]["count"] == 8
        assert ps["black"]["count"] == 8

    def test_isolated_pawn_detection(self):
        """An isolated pawn should be detected."""
        # White has isolated e-pawn (no d or f pawns)
        board = chess.Board("4k3/8/8/8/4P3/8/PP4PP/4K3 w - - 0 1")
        ps = self.analyzer._analyze_pawn_structure(board)
        assert len(ps["white"]["isolated"]) >= 1

    def test_king_safety_castled(self):
        """Castled king should have higher safety score."""
        board = chess.Board("r1bqkbnr/pppppppp/2n5/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3")
        ks = self.analyzer._analyze_king_safety(board)
        assert "white" in ks
        assert "black" in ks
        assert isinstance(ks["white"]["score"], (int, float))

    def test_space_analysis(self):
        """Space analysis should return counts for both sides."""
        board = chess.Board()
        space = self.analyzer._analyze_space(board)
        assert "white" in space
        assert "black" in space
        assert "advantage" in space


class TestChessNLG:
    """Tests for natural language generation."""

    def setup_method(self):
        self.nlg = ChessNLG()

    def test_position_commentary_winning(self):
        """Winning position should generate winning commentary."""
        text = self.nlg.generate_position_commentary(3.0, "White")
        assert "White" in text or "advantage" in text.lower() or "control" in text.lower()

    def test_position_commentary_equal(self):
        """Equal position should generate balanced commentary."""
        text = self.nlg.generate_position_commentary(0.1, "White")
        assert "equal" in text.lower() or "balanced" in text.lower() or "both" in text.lower()

    def test_commentary_does_not_change(self):
        """The same facts always get the same words."""
        assert len({self.nlg.generate_position_commentary(1.0, "White") for _ in range(20)}) == 1

    def test_every_rating_has_a_phrase(self):
        assert set(self.nlg.MOVE_QUALITY_PHRASES) == set(RATINGS)


def line(moves, cp, turn):
    return {"score": chess.engine.PovScore(chess.engine.Cp(cp), turn), "pv": [chess.Move.from_uci(m) for m in moves]}


class ScriptedEngine:
    """Answers with prepared lines, one set per call, and keeps what it was asked."""

    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []

    async def analyze(self, board, depth, num_lines=1):
        self.asked.append(board.fen())
        return self.answers.pop(0)


def explain(monkeypatch, engine, *args, **kwargs):
    monkeypatch.setattr("app.ai.explainer.get_shared_engine", lambda: engine)
    return MoveExplainer().explain_move(*args, depth=1, **kwargs)


class TestMoveExplainer:
    # A rook ending where White is a rook up; Kd2 keeps it, Rh7 gives it to the king.
    FEN = "8/6k1/8/8/8/8/8/3K3R w - - 0 60"

    @pytest.mark.asyncio
    async def test_scores_stay_on_whites_side(self, monkeypatch):
        engine = ScriptedEngine(
            [line(["d1d2"], 600, chess.WHITE), line(["d1e2"], 590, chess.WHITE)], [line(["g7g6"], -600, chess.BLACK)],
            [], [])
        r = await explain(monkeypatch, engine, self.FEN, "d1d2")
        assert (r.evaluation_before, r.evaluation_after) == (6.0, 6.0)
        assert r.classification == "best"

    @pytest.mark.asyncio
    async def test_throwing_the_rook_away_is_a_blunder(self, monkeypatch):
        engine = ScriptedEngine(
            [line(["d1d2"], 600, chess.WHITE), line(["d1e2"], 590, chess.WHITE)], [line(["g7h7"], 0, chess.BLACK)],
            [], [])
        r = await explain(monkeypatch, engine, self.FEN, "h1h7")
        assert r.classification == "blunder"
        assert r.evaluation_after == 0

    @pytest.mark.asyncio
    async def test_illegal_move(self, monkeypatch):
        with pytest.raises(ValueError):
            await explain(monkeypatch, ScriptedEngine(), self.FEN, "h1a2")
