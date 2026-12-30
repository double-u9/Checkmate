import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { squaresOf, fenOf, castlingOf } from '../src/core/position.ts';
import { reviewGame, toMoves, type Analyser } from '../src/core/review.ts';

/** Says that White is two pawns up everywhere, so that a draw by rule stands out. */
const stub: Analyser = {
  size: 1,
  async analyse(fen) {
    const g = new Chess(fen), white = g.turn() === 'w' ? 1 : -1;
    return { fen, lines: g.moves({ verbose: true }).slice(0, 3).map((m) => ({ cp: 200 * white, depth: 12, pv: [m.lan] })) };
  },
};
const play = (moves: string[], fen?: string) => { const g = new Chess(fen); moves.forEach((m) => g.move(m)); return toMoves(g); };
const KNIGHTS = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];

test('a third repetition is only a draw when the game stopped there', async () => {
  const on = await reviewGame(play([...KNIGHTS, ...KNIGHTS, 'e4', 'e5']), stub);
  assert.deepEqual(on.moves[7].evalAfter, { cp: 200 }, 'nobody claimed it, so the game went on at its real value');
  const end = await reviewGame(play([...KNIGHTS, ...KNIGHTS]), stub);
  assert.deepEqual(end.moves[7].evalAfter, { cp: 0 }, 'the game ended there');
});
test('a repetition that was followed by a resignation is not called a draw', async () => {
  const r = await reviewGame(play([...KNIGHTS, ...KNIGHTS]), stub, { result: '1-0' });
  assert.deepEqual(r.moves[7].evalAfter, { cp: 200 });
});
test('a fifth repetition ends the game by itself', async () => {
  const r = await reviewGame(play([...KNIGHTS, ...KNIGHTS, ...KNIGHTS, ...KNIGHTS, 'e4']), stub);
  assert.deepEqual(r.moves[11].evalAfter, { cp: 200 }, 'the fourth does not');
  assert.deepEqual(r.moves[15].evalAfter, { cp: 0 });
});
test('fifty quiet moves need a claim, seventy-five do not, and mate comes before both', async () => {
  const at = (n: number) => `6k1/8/8/8/8/8/R7/K7 w - - ${n} 120`;
  const one = await reviewGame(play(['Ra3', 'Kf7', 'Ra4'], at(98)), stub);
  assert.deepEqual(one.moves[1].evalAfter, { cp: 200 }, 'nobody claimed at fifty');
  const two = await reviewGame(play(['Ra3', 'Kf7', 'Ra4'], at(148)), stub);
  assert.deepEqual(two.moves[1].evalAfter, { cp: 0 }, 'seventy-five');
  const mate = await reviewGame(play(['Ra8#'], '6k1/5ppp/8/8/8/8/R7/K7 w - - 99 120'), stub);
  assert.deepEqual(mate.moves[0].evalAfter, { mate: 0 });
  assert.equal(mate.moves[0].winAfter, 100, 'a mate on the fiftieth move wins');
});
test('stalemate and bare kings are draws wherever they come', async () => {
  const s = await reviewGame(play(['Qf7'], '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1'), stub);
  assert.deepEqual(s.moves[0].evalAfter, { cp: 0 });
  const k = await reviewGame(play(['Kxd2'], '7k/8/8/8/8/8/3n4/4K3 w - - 0 1'), stub);
  assert.deepEqual(k.moves[0].evalAfter, { cp: 0 });
});
test('moves played earlier count towards a repetition', async () => {
  const all = play([...KNIGHTS, ...KNIGHTS]);
  const r = await reviewGame(all.slice(-2), stub, { earlier: all.slice(0, -2) });
  assert.deepEqual(r.moves[1].evalAfter, { cp: 0 });
});
test('progress reaches the end only when the review is done', async () => {
  let last = 0, calls = 0, early = 0;
  const slow: Analyser = { size: 1, analyse: async (fen, o) => { calls++; if (last >= 1) early++; const a = await stub.analyse(fen, o); return (o.multipv === 3 && calls < 6) ? { ...a, lines: a.lines.map((l) => ({ ...l, cp: (l.cp ?? 0) * (calls % 2 ? 4 : -4) })) } : a; } };
  await reviewGame(play(['e4', 'e5', 'Nf3', 'Nc6']), slow, { onProgress: (d, t) => { assert.ok(d / t >= last, 'never goes back'); last = d / t; } });
  assert.ok(calls > 5, 'some positions got a second look');
  assert.equal(early, 0, 'no search ran after the bar was full');
  assert.equal(last, 1);
});

const HOME = 'r3k2r/8/8/8/8/8/8/R3K2R';
test('castling rights are never made up from where the pieces stand', () => {
  assert.equal(fenOf(squaresOf(`${HOME} w - - 0 1`), 'w'), `${HOME} w - - 0 1`);
  assert.equal(castlingOf(squaresOf(`${HOME} w - - 0 1`)), 'KQkq', 'these could still be allowed');
  assert.equal(fenOf(squaresOf(`${HOME} w - - 0 1`), 'w', 'Kq'), `${HOME} w Kq - 0 1`);
  assert.equal(fenOf(squaresOf('r3k3/8/8/8/8/8/8/R3K2R w - - 0 1'), 'b', 'KQkq'), 'r3k3/8/8/8/8/8/8/R3K2R b KQq - 0 1', 'a right without its rook is dropped');
});
