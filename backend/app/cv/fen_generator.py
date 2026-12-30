"""Turns a read board into FEN, claiming no more than the picture shows."""

import chess


class FENGenerator:
    def generate(self, squares: list[str], turn: str = "w") -> str:
        """`squares` holds 64 letters, a8 first, "." when empty.

        A picture cannot show whose move it is, so that is the caller's choice. Castling is
        allowed only where king and rook still stand on their home squares.
        """
        if len(squares) != 64:
            raise ValueError("A board has 64 squares")
        board = chess.Board(None)
        for i, letter in enumerate(squares):
            if letter != ".":
                board.set_piece_at(chess.square(i % 8, 7 - i // 8), chess.Piece.from_symbol(letter))
        board.turn = turn == "w"
        board.set_castling_fen("KQkq")
        board.castling_rights = board.clean_castling_rights()
        return board.fen()

    @staticmethod
    def problem(fen: str) -> str | None:
        """Why a position cannot be played on, in plain words, or None when it can."""
        try:
            board = chess.Board(fen)
        except ValueError as e:
            return str(e)
        status = board.status()
        if status == chess.STATUS_VALID:
            return None
        reasons = [
            (chess.STATUS_NO_WHITE_KING, "White has no king"),
            (chess.STATUS_NO_BLACK_KING, "Black has no king"),
            (chess.STATUS_TOO_MANY_KINGS, "There are too many kings"),
            (chess.STATUS_PAWNS_ON_BACKRANK, "A pawn stands on the first or last rank"),
            (chess.STATUS_OPPOSITE_CHECK, "The side that just moved is in check"),
        ]
        return next((text for flag, text in reasons if status & flag), "This position cannot happen in a game")

    @classmethod
    def validate(cls, fen: str) -> bool:
        return cls.problem(fen) is None
