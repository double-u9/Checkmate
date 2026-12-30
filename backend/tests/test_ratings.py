"""The twelve ratings: each rule by itself, then every move of real games against the web app."""

import json
from pathlib import Path

import chess
import pytest

from app.chess_engine.ratings import RATINGS, Context, Line, Played, judge

CASES = json.loads((Path(__file__).parent / "shared" / "rating_cases.json").read_text())
OPERA = "e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5"


def ctx(line, before, after_cp, fen=chess.STARTING_FEN, **extra):
    """The last move of a short line, with made-up scores in centipawns for the mover."""
    board, played = chess.Board(fen), []
    for san in line.split():
        move = board.parse_san(san)
        played.append(Played(board.fen(), move.uci()))
        board.push(move)
    here = chess.Board(played[-1].before)
    lines = [Line([here.parse_san(san).uci()], cp=cp) for san, cp in before]
    return Context(played[-1], lines, [Line(["0000"], cp=-after_cp)] if any(board.legal_moves) else [],
                   previous=played[-2] if len(played) > 1 else None, **extra)


def rate(*args, **kw):
    return judge(ctx(*args, **kw)).rating


def test_the_twelve_names_in_order():
    assert RATINGS == ("brilliant", "great", "best", "excellent", "good", "book",
                       "forced", "tricky", "inaccuracy", "mistake", "miss", "blunder")


@pytest.mark.parametrize("expected, args, kw", [
    ("brilliant", (OPERA + " Nxb5", [("Nxb5", 400), ("Be2", 150)], 400), {}),
    ("great", ("e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5", [("Ng5", 300), ("d3", 20)], 300), {}),
    ("best", ("e4 e5 Nf3", [("Nf3", 40), ("Nc3", 25)], 40), {}),
    ("excellent", ("e4 e5 a3", [("Nf3", 100), ("Nc3", 90)], 85), {}),
    ("good", ("e4 e5 a3", [("Nf3", 100), ("Nc3", 90)], 60), {}),
    ("book", ("e4 c5", [("e5", -20)], -30), {"is_book": True}),
    ("forced", ("e4 d5 exd5 Qxd5", [("Qxd5", 0), ("Nf6", -300)], 0), {}),
    ("tricky", ("e4 e5 Nf3 Nc6 Bc4 Nd4", [("Nf6", -20), ("Bc5", -25)], -110), {"probe_win": 62}),
    ("inaccuracy", ("e4 e5 a3", [("Nf3", 100), ("Nc3", 90)], 5), {}),
    ("mistake", ("e4 e5 a3", [("Nf3", 100), ("Nc3", 90)], -80), {}),
    ("miss", ("f3 e5 g4 d6", [("Qh4", 1500), ("d5", 200)], 60), {"previous_loss": 40}),
    ("blunder", ("e4 e5 a3", [("Nf3", 100), ("Nc3", 90)], -300), {}),
])
def test_each_rating_has_a_rule(expected, args, kw):
    assert rate(*args, **kw) == expected


def test_the_only_legal_move_is_forced():
    assert rate("Kh7", [("Kh7", -500)], -500, fen="4R1k1/5pp1/7p/8/8/8/5PPP/6K1 b - - 0 1") == "forced"


def test_a_better_evaluation_alone_is_not_brilliant():
    """The first version called any jump in the score brilliant."""
    assert rate("e4 e5 Nf3", [("Nf3", 40), ("Nc3", 25)], 400) == "best"


def test_a_lost_edge_in_a_won_game_is_no_blunder():
    """From +15 to +11 nothing changes. The first version called this a blunder."""
    assert rate("e4 e5 a3", [("Nf3", 1500), ("Nc3", 1400)], 1100) in ("excellent", "good")


def test_mate_is_never_worse_than_best():
    assert rate("f3 e5 g4 Qh4#", [("Qh4", 10000), ("d5", 200)], 0) == "best"


def test_illegal_moves_are_refused():
    with pytest.raises(ValueError):
        Played(chess.STARTING_FEN, "e2e5")


def test_same_answers_as_the_web_app():
    seen, wrong = set(), []
    for c in CASES:
        line = lambda l: Line(l["pv"], cp=l.get("cp", 0), mate=l.get("mate"))
        prev = c.get("previous")
        j = judge(Context(
            Played(c["fen"], c["uci"]), [line(l) for l in c["before"]], [line(l) for l in c["after"]],
            previous=Played(prev["fen"], prev["uci"]) if prev else None, previous_loss=prev["loss"] if prev else 0,
            probe_win=c.get("probe"),
        ))
        seen.add(j.rating)
        offer = j.offer and {"accept": j.offer.accept, "cost": j.offer.cost}
        if j.rating != c["rating"] or abs(j.loss - c["loss"]) > 0.01 or offer != c["offer"]:
            wrong.append((c["fen"], c["uci"], c["rating"], j.rating, c["offer"], offer))
    assert not wrong, wrong[:5]
    assert len(CASES) > 300 and len(seen) >= 10
