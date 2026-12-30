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
EXCELLENT, GOOD, INACCURACY, MISTAKE = 2, 5, 10, 20
ONLY_MOVE = 10
WINNING = 70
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


def judge(ctx: Context) -> Judged:
    move = ctx.move
    first = ctx.before[0] if ctx.before else None
    best_win = first.win if first else 50.0
    second_win = ctx.before[1].win if len(ctx.before) > 1 else best_win
    is_top = bool(first and first.pv and first.pv[0] == move.uci)

    after = _win_after(ctx)
    loss = 0.0 if is_top else max(0.0, best_win - after)
    listed = next((l for l in ctx.before if l.pv and l.pv[0] == move.uci), None)
    if listed and not is_top:
        loss = min(loss, max(0.0, best_win - listed.win))
    if after == 100:
        loss = 0.0
    if is_top and after < best_win - 1 and not ctx.drawn:
        after = best_win

    def done(rating, offer=None, wants_probe=None):
        return Judged(rating, best_win, after, loss, offer, wants_probe)

    # Mate is mate, however well known the trap is.
    if ctx.is_book and loss < MISTAKE and not move.san.endswith("#"):
        return done("book")
    squares = parse_board(move.before)
    legal = chess.Board(move.before).legal_moves.count()
    if legal == 1:
        return done("forced")

    best = is_top or loss < 0.05
    alternative = second_win if is_top else best_win
    previous = ctx.previous
    recapture = bool(move.captured and previous and previous.captured and previous.to == move.to)

    if loss <= EXCELLENT and after >= 45 and alternative < DECIDED:
        offer = find_sacrifice(move, previous)
        if offer:
            return done("brilliant", offer)

    if best:
        gap = best_win - second_win if is_top else 0.0
        if gap >= MISTAKE and (recapture or (in_check(squares, move.side) and legal <= 3)):
            return done("forced")
        free = bool(move.captured) and move.captured != "p" and exchange(squares, idx(move.to), move.side) >= 3
        saved = not move.captured and "+" not in move.san and exchange(squares, idx(move.start), other(move.side)) >= 2
        turns = (second_win < 45 <= best_win) or (second_win < WINNING <= best_win)
        if (gap >= ONLY_MOVE and (turns or gap >= MISTAKE) and second_win < 85 and best_win >= 30
                and not move.san.endswith("#") and not recapture and not free and not saved):
            return done("great")
        return done("best")

    if (previous and ctx.previous_loss >= INACCURACY and best_win >= WINNING
            and loss >= INACCURACY and 30 <= after < WINNING):
        return done("miss")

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
    b, best = parse_board(move.after), None
    board = chess.Board(move.after)
    for m in board.legal_moves:
        victim = _victim(board, m)
        if not victim:
            continue
        to = chess.square_name(m.to_square)
        gain = exchange(b, idx(to), other(move.side))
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
