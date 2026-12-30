"""Move Explainer — the Explainable Chess AI layer."""

import chess
from loguru import logger

from app.chess_engine.stockfish import get_shared_engine
from app.chess_engine.evaluator import PositionEvaluator
from app.chess_engine.openings import opening_of
from app.chess_engine.ratings import Context, Played, judge, move_accuracy
from app.cv.fen_generator import FENGenerator
from app.ai.tactical_motifs import TacticalMotifDetector
from app.ai.strategic import StrategicAnalyzer
from app.ai.nlg import ChessNLG
from app.models.schemas import ExplanationResponse


class MoveExplainer:
    """
    Explains WHY a move is good or bad using:
    1. Tactical motif detection
    2. Strategic analysis
    3. Engine evaluation comparison
    4. Natural language generation
    """

    def __init__(self):
        self.evaluator = PositionEvaluator()
        self.motif_detector = TacticalMotifDetector()
        self.strategic = StrategicAnalyzer()
        self.nlg = ChessNLG()

    @property
    def engine(self):
        """Lazily access the shared Stockfish engine singleton."""
        return get_shared_engine()

    async def explain_move(
        self, fen: str, move_uci: str, depth: int = 18,
        previous_fen: str | None = None, previous_move_uci: str | None = None,
    ) -> ExplanationResponse:
        """Rates a move and says why. Scores are in pawns, from White's side.

        With the opponent's last move as well, a missed punishment ("miss") and a forced
        recapture can be told apart from an ordinary mistake or best move.
        """
        if problem := FENGenerator.problem(fen):
            raise ValueError(problem)
        board = chess.Board(fen)
        try:
            played = Played(fen, move_uci)
        except chess.InvalidMoveError as e:
            raise ValueError(f"{move_uci} is not a move") from e
        move = chess.Move.from_uci(move_uci)
        board_after = board.copy()
        board_after.push(move)

        info_before = await self.engine.analyze(board, depth, num_lines=3)
        info_after = await self.engine.analyze(board_after, depth, num_lines=3)
        score_before, _ = self.evaluator.extract_score(info_before[0])
        score_after, _ = self.evaluator.final_score(board_after) or self.evaluator.extract_score(info_after[0])

        ctx = Context(
            played, self.evaluator.lines(info_before), self.evaluator.lines(info_after),
            is_book=opening_of(played.after) is not None,
        )
        if previous_fen and previous_move_uci:
            await self._add_previous(ctx, previous_fen, previous_move_uci, depth)
        judged = judge(ctx)
        if judged.wants_probe:
            ctx.probe_win = await self._after_reply(board_after, judged.wants_probe, depth)
            judged = judge(ctx)

        motifs = self.motif_detector.detect_motifs(board, move)
        ideas = self._compare_strategies(self.strategic.analyze(board), self.strategic.analyze(board_after))
        best = info_before[0].get("pv")
        best_san = board.san(best[0]) if best else None
        return ExplanationResponse(
            move_san=played.san,
            evaluation_before=round(score_before, 2),
            evaluation_after=round(score_after, 2),
            explanation=self.nlg.generate_move_explanation(
                move_san=played.san,
                classification=judged.rating,
                tactical_motifs=motifs,
                strategic_ideas=ideas,
                score_before=score_before,
                score_after=score_after,
                best_move=best_san if best and best[0] != move else None,
            ),
            tactical_motifs=motifs,
            strategic_ideas=ideas,
            classification=judged.rating,
            win_chance_lost=round(judged.loss, 1),
            accuracy=round(move_accuracy(judged.loss), 1),
            best_move_san=best_san,
        )

    async def _add_previous(self, ctx: Context, fen: str, uci: str, depth: int):
        ctx.previous = Played(fen, uci)
        if ctx.previous.after.split(" ")[:4] != ctx.move.before.split(" ")[:4]:
            raise ValueError("The previous move does not lead to this position")
        before = self.evaluator.lines(await self.engine.analyze(chess.Board(fen), depth, num_lines=1))
        if before and before[0].pv[0] != uci and ctx.before:
            ctx.previous_loss = max(0.0, before[0].win - (100 - ctx.before[0].win))

    async def _after_reply(self, board: chess.Board, reply: str, depth: int) -> float | None:
        """The mover's win chance once the opponent has taken the bait."""
        taken = board.copy()
        taken.push(chess.Move.from_uci(reply))
        lines = self.evaluator.lines(await self.engine.analyze(taken, depth, num_lines=1))
        return lines[0].win if lines else None

    def _compare_strategies(self, before: dict, after: dict) -> list[str]:
        """Compare strategic factors before and after a move to identify changes."""
        ideas = []

        # King safety change
        for color in ["white", "black"]:
            ks_before = before["king_safety"].get(color, {}).get("score", 5)
            ks_after = after["king_safety"].get(color, {}).get("score", 5)
            if ks_after < ks_before - 2:
                ideas.append(f"{color.capitalize()}'s king becomes more vulnerable")
            elif ks_after > ks_before + 2:
                ideas.append(f"{color.capitalize()}'s king safety improves")

        # Space change
        space_before = before["space"]
        space_after = after["space"]
        if space_after.get("advantage") != space_before.get("advantage"):
            ideas.append(f"Space control shifts to {space_after.get('advantage', 'unclear')}")

        # Piece activity
        for color in ["white", "black"]:
            mob_before = before["piece_activity"].get(color, {}).get("mobility", 0)
            mob_after = after["piece_activity"].get(color, {}).get("mobility", 0)
            if mob_after > mob_before + 5:
                ideas.append(f"{color.capitalize()}'s pieces become more active")

        # New themes
        new_themes = set(after.get("themes", [])) - set(before.get("themes", []))
        for theme in new_themes:
            ideas.append(f"Creates {theme}")

        return ideas[:4]
