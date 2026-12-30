"""Reads scores out of engine results. Move ratings live in ratings.py."""

import chess
import chess.engine

from app.chess_engine.ratings import Line


class PositionEvaluator:
    @staticmethod
    def extract_score(info: chess.engine.InfoDict) -> tuple[float, int | None]:
        """(pawns, mate in), both from White's side. A mate counts as 100 pawns."""
        score = info.get("score")
        if score is None:
            return 0.0, None
        white = score.white()
        if white.is_mate():
            return (100.0 if white > chess.engine.Cp(0) else -100.0), white.mate()
        return white.score() / 100, None

    @staticmethod
    def lines(infos: list[chess.engine.InfoDict]) -> list[Line]:
        """Engine lines the way ratings.py wants them: scored for the side to move."""
        out = []
        for info in infos:
            if "score" in info and info.get("pv"):
                s = info["score"].relative
                out.append(Line([m.uci() for m in info["pv"]], cp=s.score() or 0, mate=s.mate()))
        return out

    @staticmethod
    def final_score(board: chess.Board) -> tuple[float, int | None] | None:
        """The score of a finished game, or None while moves are left."""
        if board.is_checkmate():
            return (-100.0 if board.turn == chess.WHITE else 100.0), 0
        if board.is_stalemate() or board.is_insufficient_material():
            return 0.0, None
        return None

    @staticmethod
    def classify_position(board: chess.Board) -> str:
        """Opening, middlegame or endgame, by what is on the board and not by the move number."""
        count = lambda *types: sum(chess.popcount(board.pieces_mask(t, c)) for t in types for c in chess.COLORS)
        majors_minors = count(chess.QUEEN, chess.ROOK, chess.BISHOP, chess.KNIGHT)
        if majors_minors <= 6:
            return "endgame"
        home = sum(
            1 for color, rank in ((chess.WHITE, 0), (chess.BLACK, 7)) for file, piece in
            ((1, chess.KNIGHT), (6, chess.KNIGHT), (2, chess.BISHOP), (5, chess.BISHOP), (4, chess.KING))
            if board.piece_at(chess.square(file, rank)) == chess.Piece(piece, color)
        )
        return "opening" if majors_minors >= 12 and home >= 4 else "middlegame"
