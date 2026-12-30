"""Unit tests for the Chess Engine module."""

import pytest
import chess
import chess.engine

from app.chess_engine.analyzer import ChessAnalyzer
from app.chess_engine.evaluator import PositionEvaluator
from app.chess_engine.threats import ThreatDetector


class TestPositionEvaluator:
    """Tests for evaluation utilities."""

    def setup_method(self):
        self.evaluator = PositionEvaluator()

    def test_classify_position_opening(self):
        """Starting position should be classified as opening."""
        board = chess.Board()
        assert self.evaluator.classify_position(board) == "opening"

    def test_classify_position_endgame(self):
        """Few pieces should be classified as endgame."""
        board = chess.Board("4k3/8/8/8/8/8/8/4K2R w K - 0 50")
        assert self.evaluator.classify_position(board) == "endgame"

    def test_bare_middlegame(self):
        """Many pieces left but nobody at home: not an opening, whatever the move number says."""
        board = chess.Board("2rq1rk1/pb1nbppp/1p2pn2/3p4/3P4/1PNBPN2/PB2QPPP/2R2RK1 w - - 0 3")
        assert self.evaluator.classify_position(board) == "middlegame"

    def test_mate_scores_keep_their_side(self):
        info = {"score": chess.engine.PovScore(chess.engine.Mate(2), chess.BLACK)}
        assert self.evaluator.extract_score(info) == (-100.0, -2)

    def test_scores_are_from_whites_side(self):
        info = {"score": chess.engine.PovScore(chess.engine.Cp(150), chess.BLACK)}
        assert self.evaluator.extract_score(info) == (-1.5, None)


class TestThreatDetector:
    """Tests for threat detection."""

    def setup_method(self):
        self.detector = ThreatDetector()

    def test_detect_hanging_piece(self):
        """An undefended piece attacked by opponent should be detected."""
        # Black knight on d5 attacked by white pawn, no defenders
        board = chess.Board("4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1")
        threats = self.detector._detect_hanging_pieces(board)
        hanging = [t for t in threats if t["type"] == "hanging_piece"]
        # The knight on d5 is attacked by e4 pawn
        assert [t["squares"] for t in hanging] == [["d5"]]

    def test_detect_mate_threat(self):
        """Scholar's mate position should detect mate threat."""
        # White can play Qxf7# 
        board = chess.Board("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4")
        threats = self.detector._detect_mate_threats(board)
        mate_threats = [t for t in threats if t["type"] == "mate_threat"]
        assert len(mate_threats) >= 1

    def test_detect_threats_no_crash(self):
        """Threat detection should not crash on any valid position."""
        positions = [
            "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
            "r1bqkb1r/pppppppp/2n2n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
            "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
            "8/8/8/8/8/8/6k1/4K2R w - - 0 1",
        ]
        for fen in positions:
            board = chess.Board(fen)
            threats = self.detector.detect_threats(board)
            assert isinstance(threats, list)

    def test_pin_detection_basic(self):
        """Pin along a rank/file should be detected."""
        # Black rook pins white knight to white king
        board = chess.Board("4k3/8/8/8/r3N2K/8/8/8 w - - 0 1")
        threats = self.detector._detect_pins(board)
        # The knight on e4 is pinned to the king on h4 by rook on a4
        pin_threats = [t for t in threats if t["type"] == "pin"]
        assert len(pin_threats) >= 1


class TestChessUtils:
    """Tests for chess utility functions."""

    def test_starting_fen_is_valid(self):
        """Standard starting FEN should be valid."""
        fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        board = chess.Board(fen)
        assert board.is_valid()

    def test_legal_moves_from_start(self):
        """Starting position should have 20 legal moves."""
        board = chess.Board()
        assert len(list(board.legal_moves)) == 20

    def test_fen_roundtrip(self):
        """FEN should survive a set-get roundtrip."""
        fen = "r1bqkb1r/pppppppp/2n2n2/8/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3"
        board = chess.Board(fen)
        assert board.fen() == fen


class TestFinishedGames:
    """No engine is asked here: it has no move to give and used to be waited for."""

    @pytest.mark.asyncio
    async def test_checkmate(self):
        r = await ChessAnalyzer().analyze_position("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3")
        assert r.evaluation == -100 and r.best_move is None and "Black has won" in r.explanation

    @pytest.mark.asyncio
    async def test_stalemate(self):
        r = await ChessAnalyzer().analyze_position("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")
        assert r.evaluation == 0 and "Stalemate" in r.explanation

    @pytest.mark.asyncio
    @pytest.mark.parametrize("fen", ["nonsense", "8/8/8/8/8/8/8/K7 w - - 0 1", "k6P/8/8/8/8/8/8/K7 w - - 0 1"])
    async def test_impossible_positions_are_refused(self, fen):
        with pytest.raises(ValueError):
            await ChessAnalyzer().analyze_position(fen)


class TestThemes:
    def test_isolated_pawns_of_both_sides(self):
        themes = ChessAnalyzer()._detect_strategic_themes(chess.Board("4k3/3p4/8/8/8/8/PP6/4K3 w - - 0 1"))
        assert "isolated pawn (Black)" in themes and "isolated pawn (White)" not in themes

    def test_king_on_a1_is_seen(self):
        """a1 is square number 0, which reads as "no king" in a careless test."""
        ChessAnalyzer()._detect_strategic_themes(chess.Board("4k3/8/8/8/8/8/8/K7 w - - 0 1"))
        from app.ai.strategic import StrategicAnalyzer
        safety = StrategicAnalyzer()._analyze_king_safety(chess.Board("4k3/8/8/8/8/8/PP6/K7 w - - 0 1"))
        assert safety["white"]
