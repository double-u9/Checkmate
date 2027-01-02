"""The twelve move ratings, by the same rules as frontend/src/core/classify.ts.

A move is judged by the win chance it gives away, never by the raw change in centipawns:
going from +9 to +7 costs nothing, going from +1 to -1 costs a lot. The limits
(2, 5, 10 and 20 points) and the ideas behind Brilliant, Great, Miss and Tricky follow the
definitions chess.com publishes. "Forced" has no published definition, so its rule is ours.
"""

import math
from dataclasses import dataclass, field

import chess

from app.chess_engine.material import (
    VALUE, Offer, best_capture, biggest_offer, capture, exchange, fork_targets, idx, in_check, other, parse_board,
)

RATINGS = (
    "brilliant", "great", "best", "excellent", "good", "book",
    "forced", "tricky", "inaccuracy", "mistake", "miss", "blunder",
)
SAME = 0.5  # less than half a point is no difference: the move is as good as the best one
EXCELLENT, GOOD, INACCURACY, MISTAKE = 2, 5, 10, 20
ONLY_MOVE = 10
WINNING = 70
SHORT_MATE = 3  # missing a mate this short, or allowing it, never counts as a good move
DECIDED = 96
SACRIFICE = 2


@dataclass
class Line:
    """One engine line, scored for the side to move. `mate` wins over `cp`."""
    pv: list[str]
    cp: float = 0
    mate: int | None = None

    @property
    def win(self) -> float:
        """Win chance in percent. The curve is the one lichess publishes."""
        if self.mate is not None:
            return 100.0 if self.mate > 0 else 0.0
        cp = max(-1500, min(1500, self.cp))
        return 50 + 50 * (2 / (1 + math.exp(-0.00368208 * cp)) - 1)


@dataclass
class Played:
    """A move together with the position it was played in."""
    before: str
    uci: str
    after: str = field(init=False)
    captured: str | None = field(init=False)
    san: str = field(init=False)

    def __post_init__(self):
        board = chess.Board(self.before)
        move = chess.Move.from_uci(self.uci)
        if move not in board.legal_moves:
            raise ValueError(f"Illegal move {self.uci} in {self.before}")
        self.captured = _victim(board, move)
        self.san = board.san(move)
        board.push(move)
        self.after = board.fen()

    @property
    def side(self) -> str:
        return self.before.split(" ")[1]

    @property
    def start(self) -> str:
        return self.uci[:2]

    @property
    def to(self) -> str:
        return self.uci[2:4]


@dataclass
class Context:
    move: Played
    before: list[Line]
    after: list[Line] = field(default_factory=list)  # empty when the game is over
    previous: Played | None = None
    previous_loss: float = 0
    is_book: bool = False
    drawn: bool = False  # the move ends the game as a draw by rule
    probe_win: float | None = None  # mover's win chance once the bait is taken


@dataclass
class Judged:
    rating: str
    win_before: float
    win_after: float
    loss: float
    offer: Offer | None = None
    wants_probe: str | None = None  # a second look is needed at this reply


def move_accuracy(loss: float) -> float:
    return max(0.0, min(100.0, 103.1668 * math.exp(-0.04354 * loss) - 3.1669))


@dataclass
class Weighed:
    """What the best move and the played move are worth, measured so that the two can be compared."""
    first: Line | None
    listed: Line | None
    played: float
    other: float  # the best there was apart from this move
    best: float
    is_top: bool


def weigh(ctx: Context) -> Weighed:
    move = ctx.move
    first = ctx.before[0] if ctx.before else None
    listed = next((l for l in ctx.before if l.pv and l.pv[0] == move.uci), None)
    rest = next((l for l in ctx.before if l is not listed), None)
    over = move.san.endswith("#") or not ctx.after or ctx.drawn
    # A move that stands in the list was searched as deep as the best one, so their scores compare directly.
    # The end of the game, or a mate that the next position finds, is certain and comes first.
    played = _win_after(ctx) if not listed or over or ctx.after[0].mate is not None else listed.win
    rival = rest.win if rest else played
    return Weighed(first, listed, played, rival, max(played, rival), first is not None and listed is first and played >= rival)


def _mate_rank(mate: int | None) -> int | None:
    """Plies of a forced mate as the mover sees them: more is better."""
    return None if mate is None else 1000 - mate if mate > 0 else -1000 - mate


def _mate_after(ctx: Context, listed: Line | None) -> int | None:
    """The mate the move leads to, from the mover's side: 2 is mate in two, -1 is mated by the next move."""
    if ctx.move.san.endswith("#"):
        return 1
    if ctx.drawn or not ctx.after:
        return None
    mate = ctx.after[0].mate
    if mate is not None:
        return -mate if mate > 0 else 1 - mate
    return listed.mate if listed else None


def judge(ctx: Context) -> Judged:
    move = ctx.move
    w = weigh(ctx)
    is_top, best_win, after, other_win = w.is_top, w.best, w.played, w.other
    loss = best_win - after
    mate, best_mate = _mate_after(ctx, w.listed), w.first.mate if w.first else None
    mates = move.san.endswith("#")
    # A longer way to mate, or a shorter way to lose, is not the best move although the win chance is the same.
    slower = not is_top and not mates and best_mate is not None and (
        (_mate_rank(mate) or 0) < _mate_rank(best_mate) if best_mate > 0
        else mate is not None and _mate_rank(mate) < _mate_rank(best_mate))
    missed = best_mate is not None and 0 < best_mate <= SHORT_MATE and not (mate is not None and mate > 0)
    allowed = mate is not None and -SHORT_MATE <= mate < 0 and not (best_mate is not None and best_mate < 0)

    def done(rating, offer=None, wants_probe=None):
        return Judged(rating, best_win, after, loss, offer, wants_probe)

    # Mate is mate, however well known the trap is.
    if ctx.is_book and loss < MISTAKE and not mates:
        return done("book")
    squares = parse_board(move.before)
    legal = chess.Board(move.before).legal_moves.count()
    if legal == 1:
        return done("forced")

    previous = ctx.previous
    recapture = bool(move.captured and previous and previous.captured and previous.to == move.to)

    if loss <= EXCELLENT and after >= 45 and other_win < DECIDED:
        offer = find_sacrifice(move, previous)
        if offer:
            return done("brilliant", offer)

    if is_top or (loss < SAME and not slower and not allowed):
        gap = max(0.0, after - other_win)
        if gap >= MISTAKE and (recapture or (in_check(squares, move.side) and legal <= 3)):
            return done("forced")
        free = bool(move.captured) and move.captured != "p" and exchange(squares, idx(move.to), move.side) >= 2
        saved = not move.captured and "+" not in move.san and exchange(squares, idx(move.start), other(move.side)) >= 2
        turns = (other_win < 45 <= after) or (other_win < WINNING <= after)
        if (gap >= ONLY_MOVE and (turns or gap >= MISTAKE) and other_win < 85 and after >= 30
                and not mates and not recapture and not free and not saved):
            return done("great")
        return done("best")

    if (previous and ctx.previous_loss >= INACCURACY and best_win >= WINNING
            and loss >= INACCURACY and 30 <= after < WINNING):
        return done("miss")

    # Win chances hardly move when the game is all but decided, yet a short mate missed or walked into is a slip.
    if loss <= INACCURACY and (missed or allowed):
        return done("inaccuracy")

    if EXCELLENT < loss <= INACCURACY and after >= 30 and not recapture:
        confirmed, reply = _find_trap(ctx, after)
        if confirmed:
            return done("tricky", find_sacrifice(move, previous))
        if reply:
            return done("good" if loss <= GOOD else "inaccuracy", wants_probe=reply)

    for limit, rating in ((EXCELLENT, "excellent"), (GOOD, "good"), (INACCURACY, "inaccuracy"), (MISTAKE, "mistake")):
        if loss <= limit:
            return done(rating)
    return done("blunder")


def find_sacrifice(move: Played, previous: Played | None = None) -> Offer | None:
    """The piece a move gives up, if it is a real and voluntary sacrifice."""
    b = parse_board(move.after)
    credit = (VALUE[move.captured] if move.captured else 0) + (VALUE[move.uci[4]] - 1 if len(move.uci) > 4 else 0)
    offer = biggest_offer(b, move.side, credit)
    if offer and offer.square == move.to and previous and previous.captured and previous.to != move.to:
        # The piece still to be taken back was already owed, so it does not pay for the new one.
        owed = exchange(parse_board(move.before), idx(previous.to), move.side)
        taken = capture(b, idx(offer.accept[:2]), idx(offer.square))
        offer.cost += min(owed, exchange(taken, idx(previous.to), move.side))
    if not offer or (offer.cost < SACRIFICE and not _piece_for_pawns(b, move, offer)):
        return None
    # A piece that was lost anyway is not a sacrifice: some other move must have kept it.
    board = chess.Board(move.before)
    for m in list(board.legal_moves):
        if m.uci() == move.uci:
            continue
        victim = _victim(board, m)
        board.push(m)
        alt = biggest_offer(parse_board(board.fen()), move.side, VALUE[victim] if victim else 0)
        board.pop()
        if not alt or alt.cost < SACRIFICE:
            return offer
    return None


def _win_after(ctx: Context) -> float:
    board = chess.Board(ctx.move.after)
    if board.is_checkmate():
        return 100.0
    if ctx.drawn or board.is_stalemate() or board.is_insufficient_material():
        return 50.0
    return 100 - (ctx.after[0].win if ctx.after else 50.0)


def _victim(board: chess.Board, move: chess.Move) -> str | None:
    if board.is_en_passant(move):
        return "p"
    piece = board.piece_at(move.to_square) if board.is_capture(move) else None
    return piece.symbol().lower() if piece else None


def _piece_for_pawns(b, move: Played, offer: Offer) -> bool:
    if offer.cost < 1 or VALUE[offer.piece] < 3 or move.captured not in (None, "p"):
        return False
    return best_capture(capture(b, idx(offer.accept[:2]), idx(offer.square)), move.side) <= 1


def _threatens_mate(fen: str, side: str) -> bool:
    if in_check(parse_board(fen), other(side)):
        return False
    parts = fen.split(" ")
    parts[1], parts[3] = side, "-"
    board = chess.Board(" ".join(parts))
    for m in list(board.legal_moves):
        board.push(m)
        mate = board.is_checkmate()
        board.pop()
        if mate:
            return True
    return False


def _bait(move: Played) -> Offer | None:
    """Something left for the taking, when this move is what put it there: taking back after a trade is no bait."""
    b, was, them, best = parse_board(move.after), parse_board(move.before), other(move.side), None
    board = chess.Board(move.after)
    for m in board.legal_moves:
        victim = _victim(board, m)
        if not victim:
            continue
        to = chess.square_name(m.to_square)
        before = (VALUE[move.captured] if move.captured else 0) if to == move.to else exchange(was, idx(to), them)
        gain = exchange(b, idx(to), them) - before
        if gain >= 1 and (best is None or gain > best.cost):
            best = Offer(to, victim, m.uci(), gain)
    return best


def _find_trap(ctx: Context, after: float) -> tuple[bool, str | None]:
    """Tricky: the move offers something or threatens, and the natural answer is wrong."""
    move = ctx.move
    offer = find_sacrifice(move, ctx.previous) or _bait(move)
    if offer:
        if ctx.probe_win is None:
            return False, offer.accept
        if ctx.probe_win - after >= ONLY_MOVE and ctx.probe_win >= 50:
            return True, None
    forward = (int(move.to[1]) - int(move.start[1])) * (1 if move.side == "w" else -1)
    if forward < 0 and not move.captured:
        return False, None
    threat = bool(fork_targets(parse_board(move.after), idx(move.to))) or _threatens_mate(move.after, move.side)
    if threat and len(ctx.after) > 1 and ctx.after[0].win - ctx.after[1].win >= ONLY_MOVE:
        return True, None
    return False, None
