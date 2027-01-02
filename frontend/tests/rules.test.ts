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

/** Scores by move, from the side to move, and a note of what was asked. */
function scripted(scores: Record<string, Record<string, number>>, longer: Record<string, Record<string, number>> = {}) {
  const asked: { fen: string; nodes?: number; moves?: string[] }[] = [];
  const engine: Analyser = { size: 2, async analyse(fen, o) {
    asked.push({ fen, nodes: o.nodes, moves: o.searchmoves });
    const all = new Chess(fen).moves({ verbose: true }), own = (o.searchmoves ? longer[fen] : undefined) ?? scores[fen];
    const lines = all.filter((m) => !o.searchmoves || o.searchmoves.includes(m.lan)).map((m) => ({ cp: own ? own[m.san] ?? -900 : 0, depth: 12, pv: [m.lan] }));
    return { fen, lines: lines.sort((a, b) => b.cp - a.cp).slice(0, o.multipv ?? 1) };
  } };
  return { engine, asked };
}
test('a move whose rating is open is searched again, longer, beside the leading moves', async () => {
  const [m] = play(['a4']), first = { e4: 40, d4: 35, Nf3: 30 };
  const s = scripted({ [m.before]: first, [m.after]: { e5: 60 } }, { [m.before]: { e4: 40, d4: 35, Nf3: 30, a4: 38 } });
  const r = await reviewGame([m], s.engine, { nodes: 1000 });
  const second = s.asked.filter((a) => a.moves);
  assert.equal(second.length, 1); assert.ok(second[0].nodes! > 1000); assert.deepEqual([...second[0].moves!].sort(), ['a2a4', 'd2d4', 'e2e4', 'g1f3']);
  assert.equal(r.moves[0].rating, 'best', 'the long look finds it as good as e4');
});
test('every open move gets its second look, however many there are', async () => {
  const moves = play(['a4', 'a5', 'b4', 'b5', 'c4', 'c5', 'd4', 'd5', 'e4', 'e5', 'f4', 'f5', 'g4', 'g5', 'h4', 'h5']);
  // Each list names a move that was not played, and the position after the move reads two points lower: right at a limit.
  const scores = Object.fromEntries(moves.map((m) => [m.before, { [new Chess(m.before).moves().filter((x) => x !== m.san)[0]]: 11 }]));
  const s = scripted(scores); await reviewGame(moves, s.engine, { nodes: 1000 });
  assert.ok(s.asked.filter((a) => a.moves).length >= 14, 'the limit used to be ten');
});
test('the number of engines and the order of their answers change nothing', async () => {
  const moves = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2']);
  const scores = Object.fromEntries(moves.map((m, i) => [m.before, Object.fromEntries(new Chess(m.before).moves().map((x, k) => [x, ((k * 37 + i * 91) % 300) - 150]))]));
  const run = async (size: number, slow: boolean) => { const { engine } = scripted(scores); let n = 0;
    return JSON.stringify(await reviewGame(moves, { size, analyse: async (f, o) => { if (slow) await new Promise((r) => setTimeout(r, (n++ * 7) % 5)); return engine.analyse(f, o); } }, { nodes: 1000 })); };
  const one = await run(1, false); assert.equal(await run(4, true), one); assert.equal(await run(3, true), one);
});
test('Chess960: castling counts as a choice, so a lone king move is not forced', async () => {
  const [m] = play(['Kh7'], '4R1k1/5pp1/7p/8/8/8/5PPP/6K1 b - - 0 1');
  assert.equal((await reviewGame([m], stub)).moves[0].rating, 'forced');
  assert.equal((await reviewGame([m], stub, { castling: () => 1 })).moves[0].rating, 'best');
});

const HOME = 'r3k2r/8/8/8/8/8/8/R3K2R';
test('castling rights are never made up from where the pieces stand', () => {
  assert.equal(fenOf(squaresOf(`${HOME} w - - 0 1`), 'w'), `${HOME} w - - 0 1`);
  assert.equal(castlingOf(squaresOf(`${HOME} w - - 0 1`)), 'KQkq', 'these could still be allowed');
  assert.equal(fenOf(squaresOf(`${HOME} w - - 0 1`), 'w', 'Kq'), `${HOME} w Kq - 0 1`);
  assert.equal(fenOf(squaresOf('r3k3/8/8/8/8/8/8/R3K2R w - - 0 1'), 'b', 'KQkq'), 'r3k3/8/8/8/8/8/8/R3K2R b KQq - 0 1', 'a right without its rook is dropped');
});
