import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { judge, type MoveContext } from '../src/core/classify.ts';
import { toMoves } from '../src/core/review.ts';
import { RATINGS, type EngineLine } from '../src/core/types.ts';

/** The last move of a short line, with made-up engine scores in centipawns. */
function ctx(line: string, before: [string, number][], afterCp: number, extra: Partial<MoveContext> & { fen?: string; next?: [string, number][] } = {}): MoveContext {
  const g = new Chess(extra.fen);
  for (const m of line.split(' ')) g.move(m);
  const moves = toMoves(g);
  const move = moves[moves.length - 1];
  const lines = (fen: string, list: [string, number][]): EngineLine[] => list.map(([san, cp]) => ({
    cp, depth: 12, pv: [new Chess(fen).move(san).lan],
  }));
  const { fen: _fen, next, ...rest } = extra;
  const prev = moves[moves.length - 2];
  return {
    move, before: { fen: move.before, lines: lines(move.before, before) },
    after: { fen: move.after, lines: next ? lines(move.after, next) : new Chess(move.after).moves().length ? [{ cp: -afterCp, depth: 12, pv: [new Chess(move.after).moves({ verbose: true })[0].lan] }] : [] },
    previous: prev && { move: prev, loss: 0 }, ...rest,
  };
}
const OPERA = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5';

test('there are exactly the twelve ratings, in order', () => {
  assert.deepEqual([...RATINGS], ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder']);
});

test('Brilliant: a sound piece sacrifice that is as good as the best move', () => {
  const j = judge(ctx(`${OPERA} Nxb5`, [['Nxb5', 400], ['Be2', 150]], 400));
  assert.equal(j.rating, 'brilliant');
  assert.equal(j.offer?.accept, 'c6b5');
});
test('Brilliant needs soundness, a live game and a real sacrifice', () => {
  assert.equal(judge(ctx(`${OPERA} Nxb5`, [['Be2', 400], ['Nxb5', -300]], -300)).rating, 'blunder', 'unsound');
  assert.notEqual(judge(ctx(`${OPERA} Nxb5`, [['Nxb5', 1500], ['Be2', 1400]], 1500)).rating, 'brilliant', 'already decided');
  assert.notEqual(judge(ctx('e4 d5 exd5 Qxd5 Nc3', [['Nc3', 40], ['d4', 30]], 40)).rating, 'brilliant', 'nothing given up');
  assert.notEqual(judge(ctx('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', [['Bxc6', 30], ['Ba4', 30]], 30)).rating, 'brilliant', 'an even trade');
});
test('Great: the only move that keeps the win, and not an obvious one', () => {
  assert.equal(judge(ctx('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', [['Ng5', 300], ['d3', 20]], 300)).rating, 'great');
});
test('Great is not handed out for taking back or for a free piece', () => {
  assert.notEqual(judge(ctx('e4 d5 exd5 Qxd5', [['Qxd5', 0], ['Nf6', -300]], 0)).rating, 'great');
  assert.equal(judge(ctx('e4 e5 Nf3 Bd6 Bc4 Qg5 Nxg5', [['Nxg5', 900], ['d3', -20]], 900)).rating, 'best');
});
test('Best: the first choice when others were close', () => {
  assert.equal(judge(ctx('e4 e5 Nf3', [['Nf3', 40], ['Nc3', 25]], 40)).rating, 'best');
});
test('Excellent, Good, Inaccuracy, Mistake and Blunder follow the expected-points limits', () => {
  // 100 centipawns before; win chances from the published curve.
  const rate = (cp: number) => judge(ctx('e4 e5 a3', [['Nf3', 100], ['Nc3', 90]], cp)).rating;
  assert.equal(rate(85), 'excellent');
  assert.equal(rate(60), 'good');
  assert.equal(rate(5), 'inaccuracy');
  assert.equal(rate(-80), 'mistake');
  assert.equal(rate(-300), 'blunder');
});
test('Book: a named theory move', () => {
  assert.equal(judge(ctx('e4 c5', [['e5', -20]], -30, { isBook: true })).rating, 'book');
});
test('Forced: one legal move, or one sensible answer', () => {
  assert.equal(judge(ctx('Kh7', [['Kh7', -500]], -500, { fen: '4R1k1/5pp1/7p/8/8/8/5PPP/6K1 b - - 0 1' })).rating, 'forced');
  assert.equal(judge(ctx('e4 d5 exd5 Qxd5', [['Qxd5', 0], ['Nf6', -300]], 0)).rating, 'forced', 'the only recapture');
  assert.notEqual(judge(ctx('e4 d5 exd5 Qxd5', [['Qxd5', 0], ['Nf6', -40]], 0)).rating, 'forced', 'there was a choice');
});
test('Tricky: a second-rate move whose natural answer loses', () => {
  const base = ctx('e4 e5 Nf3 Nc6 Bc4 Nd4', [['Nf6', -20], ['Bc5', -25]], -110);
  const first = judge(base);
  assert.equal(first.wantsProbe, 'f3e5', 'asks what happens after the bait is taken');
  const then = (win: number) => judge({ ...base, probe: { reply: 'f3e5', win, line: { cp: 0, depth: 12, pv: ['d8g5'] } } }).rating;
  assert.equal(then(62), 'tricky');
  assert.equal(then(30), 'inaccuracy', 'taking the bait was fine, so there is no trap');
});
test('Miss: the opponent slipped and the win was let go', () => {
  const c = ctx('f3 e5 g4 d6', [['Qh4', 1500], ['d5', 200]], 60);
  assert.equal(judge({ ...c, previous: { ...c.previous!, loss: 40 } }).rating, 'miss');
  assert.equal(judge({ ...c, previous: { ...c.previous!, loss: 0 } }).rating, 'blunder');
});
test('Checkmate is never worse than best, even when the engine listed another mate', () => {
  assert.equal(judge(ctx('f3 e5 g4 Qh4#', [['Qh4', 10000], ['d5', 200]], 0)).rating, 'best');
});
test('A draw by rule counts as a draw', () => {
  const j = judge(ctx('e4 e5 Nf3', [['Nc3', 600]], 600, { drawn: true }));
  assert.equal(j.winAfter, 50);
  assert.equal(j.rating, 'blunder');
});
