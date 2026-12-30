"""Turns ratings, motifs and scores into short, plain sentences.

Fixed wording, no language model. The same move always gets the same text.
"""


class ChessNLG:
    MOVE_QUALITY_PHRASES = {
        "brilliant": "Brilliant. It gives up a piece, and the engine agrees that this is sound.",
        "great": "A great move: the only one that keeps the result.",
        "best": "The best move.",
        "excellent": "An excellent move, almost as strong as the best one.",
        "good": "A good move, though a little better was available.",
        "book": "A book move: known opening theory.",
        "forced": "Forced: there was no other sensible move.",
        "tricky": "A tricky move. It is not the strongest, but the natural reply is a mistake.",
        "inaccuracy": "An inaccuracy that gives away part of the position.",
        "mistake": "A mistake that costs a good part of the winning chances.",
        "miss": "A miss: the opponent slipped, and this move lets the win go.",
        "blunder": "A blunder that changes who is winning, or throws the game away.",
    }

    def generate_position_commentary(self, score: float, side_to_move: str) -> str:
        """`score` is in pawns from White's side."""
        side, size = ("White" if score > 0 else "Black"), abs(score)
        if size <= 0.3:
            return "The position is balanced. Both sides have chances."
        level = "is winning" if size > 5 else "has a clear advantage" if size > 1.5 else "is slightly better"
        return f"{side} {level} ({score:+.1f}). It is {side_to_move}'s move."

    def generate_move_explanation(
        self, move_san: str, classification: str, tactical_motifs: list[str], strategic_ideas: list[str],
        score_before: float, score_after: float, best_move: str | None = None,
    ) -> str:
        parts = [f"{move_san}. {self.MOVE_QUALITY_PHRASES[classification]}"]
        if best_move and classification in ("good", "inaccuracy", "mistake", "miss", "blunder"):
            parts.append(f"{best_move} was better.")
        parts += [self._sentence(m) for m in tactical_motifs[:2]]
        parts += [self._sentence(i) for i in strategic_ideas[:1]]
        if abs(score_before) < 100 and abs(score_after) < 100 and abs(score_after - score_before) > 0.3:
            parts.append(f"The evaluation goes from {score_before:+.1f} to {score_after:+.1f}.")
        return " ".join(parts)

    @staticmethod
    def _sentence(text: str) -> str:
        return text[:1].upper() + text[1:].rstrip(".") + "."

    def generate_tactical_commentary(self, motifs: list[str]) -> str:
        if not motifs:
            return "No immediate tactical threats here."
        return " ".join(self._sentence(m) for m in motifs[:3])
