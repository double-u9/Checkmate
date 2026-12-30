"""Tactical bookkeeping on a plain 64-entry board: what can be won, what is being offered.

A port of frontend/src/core/board.ts. tests/shared/rating_cases.json keeps the two in step.
"""

from dataclasses import dataclass

VALUE = {"p": 1, "n": 3, "b": 3, "r": 5, "q": 9, "k": 100}
KNIGHT = [(1, 2), (2, 1), (2, -1), (1, -2), (-1, -2), (-2, -1), (-2, 1), (-1, 2)]
DIAG = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
LINE = [(1, 0), (-1, 0), (0, 1), (0, -1)]
RAYS = {"b": DIAG, "r": LINE, "q": DIAG + LINE}

Squares = list[str]  # a8 first, "" when empty


def other(side: str) -> str:
    return "b" if side == "w" else "w"


def side_of(piece: str) -> str:
    return "w" if piece.isupper() else "b"


def idx(square: str) -> int:
    return (8 - int(square[1])) * 8 + ord(square[0]) - 97


def name(i: int) -> str:
    return chr(97 + i % 8) + str(8 - i // 8)


def parse_board(fen: str) -> Squares:
    out: Squares = []
    for ch in fen.split(" ")[0]:
        if ch == "/":
            continue
        out.extend([""] * int(ch) if ch.isdigit() else [ch])
    return out


def attacks(b: Squares, start: int) -> list[int]:
    p = b[start]
    if not p:
        return []
    f, r, t = start % 8, start // 8, p.lower()
    if t in RAYS:
        out = []
        for dx, dy in RAYS[t]:
            x, y = f + dx, r + dy
            while 0 <= x < 8 and 0 <= y < 8:
                out.append(y * 8 + x)
                if b[y * 8 + x]:
                    break
                x, y = x + dx, y + dy
        return out
    if t == "p":
        d = -1 if p.isupper() else 1
        steps = [(-1, d), (1, d)]
    else:
        steps = KNIGHT if t == "n" else DIAG + LINE
    return [(r + y) * 8 + f + x for x, y in steps if 0 <= f + x < 8 and 0 <= r + y < 8]


def attackers_of(b: Squares, target: int, side: str) -> list[int]:
    return [i for i in range(64) if b[i] and side_of(b[i]) == side and target in attacks(b, i)]


def in_check(b: Squares, side: str) -> bool:
    king = "K" if side == "w" else "k"
    return king in b and bool(attackers_of(b, b.index(king), other(side)))


def capture(b: Squares, start: int, to: int) -> Squares:
    n = b[:]
    p = n[start]
    if p.lower() == "p" and to // 8 == (0 if p.isupper() else 7):
        p = "Q" if p.isupper() else "q"
    n[to], n[start] = p, ""
    return n


def legal_capturers(b: Squares, target: int, side: str) -> list[int]:
    """Legal attackers of a square, cheapest first. Pins and checks are respected."""
    found = [i for i in attackers_of(b, target, side) if not in_check(capture(b, i, target), side)]
    return sorted(found, key=lambda i: VALUE[b[i].lower()])


def exchange(b: Squares, target: int, side: str) -> int:
    """Material `side` nets by starting captures on `target` (0 when it does not pay)."""
    victim = b[target]
    if not victim or side_of(victim) == side or victim.lower() == "k":
        return 0
    takers = legal_capturers(b, target, side)
    if not takers:
        return 0
    after = capture(b, takers[0], target)
    promotion = VALUE[after[target].lower()] - VALUE[b[takers[0]].lower()]
    return max(0, VALUE[victim.lower()] + promotion - exchange(after, target, other(side)))


def best_capture(b: Squares, side: str) -> int:
    """The most material `side` can win with a capture right now."""
    return max((exchange(b, i, side) for i in range(64) if b[i] and side_of(b[i]) != side), default=0)


@dataclass
class Offer:
    square: str
    piece: str
    accept: str  # the opponent's capture, in UCI
    cost: int


def biggest_offer(b: Squares, side: str, credit: int = 0) -> Offer | None:
    """The most expensive piece `side` leaves to be taken, with the opponent to move."""
    best = None
    for i, p in enumerate(b):
        if not p or side_of(p) != side or p.lower() in "kp":
            continue
        for start in legal_capturers(b, i, other(side)):
            cost = VALUE[p.lower()] - best_capture(capture(b, start, i), side) - credit
            if best is None or cost > best.cost:
                best = Offer(name(i), p.lower(), name(start) + name(i), cost)
    return best


def fork_targets(b: Squares, sq: int) -> list[int]:
    """Enemy pieces that matter, hit at once by a piece that cannot simply be taken."""
    if not b[sq]:
        return []
    me, value = side_of(b[sq]), VALUE[b[sq].lower()]
    hits = []
    for t in attacks(b, sq):
        q = b[t]
        if not q or side_of(q) == me or q.lower() == "p":
            continue
        if q.lower() == "k" or VALUE[q.lower()] > value or not attackers_of(b, t, other(me)):
            hits.append(t)
    return hits if len(hits) >= 2 and exchange(b, sq, other(me)) == 0 else []
