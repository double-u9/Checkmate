import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { judge, type MoveContext } from '../src/core/classify.ts';
import { toMoves } from '../src/core/review.ts';
import { RATINGS, type EngineLine } from '../src/core/types.ts';
import { winFromCp } from '../src/core/winprob.ts';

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

/** The same, with forced mates: a number of moves for the side to move in the position before, and after. */
function mated(line: string, before: [string, { cp?: number; mate?: number }][], after: { cp?: number; mate?: number }, extra: Partial<MoveContext> & { fen?: string } = {}) {
  const c = ctx(line, before.map(([san]) => [san, 0]), 0, extra);
  c.before.lines.forEach((l, i) => { delete l.cp; Object.assign(l, before[i][1]); });
  c.after.lines.forEach((l) => { delete l.cp; Object.assign(l, after); });
  return c;
}
const ROOKS = '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1';
test('Less than half a point is no difference, so the move is as good as the best one', () => {
  const rate = (cp: number) => judge(ctx('e4 e5 a3', [['Nf3', 100], ['Nc3', 90]], cp)).rating;
  assert.equal(rate(97), 'best');
  assert.equal(rate(90), 'excellent');
});
test('A move in the list is measured against its neighbours, not against another search', () => {
  // The next position happens to read lower; the two listed scores came from one search and are 5 centipawns apart.
  assert.equal(judge(ctx('e4 e5 Nc3', [['Nf3', 40], ['Nc3', 35]], -60)).rating, 'best');
});
test('The first choice loses its place when its score falls below the next one', () => {
  const j = judge(ctx('e4 e5 Nf3', [['Nf3', 20], ['Nc3', 90]], 20));
  assert.equal(j.rating, 'inaccuracy');
  assert.ok(Math.abs(j.loss - 6.4) < 0.5);
});
test('The first choice is no win any more when it repeats the position for the third time', () => {
  const j = judge(ctx('e4 e5 Nf3', [['Nf3', 600], ['Nc3', 590]], 600, { drawn: true }));
  assert.equal(j.winAfter, 50); assert.equal(j.rating, 'blunder');
});
test('A longer way to mate is not the best move, though it still wins', () => {
  assert.equal(judge(mated('Ra7', [['Ra7', { mate: 2 }], ['Rb7', { mate: 2 }]], { mate: -1 }, { fen: ROOKS })).rating, 'best');
  assert.equal(judge(mated('Rb7', [['Ra7', { mate: 2 }], ['Rb7', { mate: 2 }]], { mate: -1 }, { fen: ROOKS })).rating, 'best', 'another mate in two');
  assert.equal(judge(mated('Kf2', [['Ra7', { mate: 2 }], ['Rb7', { mate: 2 }]], { mate: -3 }, { fen: ROOKS })).rating, 'excellent', 'four moves instead of two');
});
test('A short mate that is missed is a slip, even when the game stays won', () => {
  assert.equal(judge(mated('Kf2', [['Ra7', { mate: 2 }], ['Rb7', { mate: 2 }]], { cp: -2000 }, { fen: ROOKS })).rating, 'inaccuracy');
  assert.equal(judge(mated('Kf2', [['Ra7', { mate: 9 }], ['Rb7', { mate: 9 }]], { cp: -2000 }, { fen: ROOKS })).rating, 'excellent', 'nobody has to see mate in nine');
});
test('Walking into a short mate is a slip, even when the game was lost', () => {
  const lost = '6k1/5ppp/8/8/8/8/q4PPP/3R2K1 w - - 0 1';
  assert.equal(judge(mated('h3', [['h3', { cp: -1400 }], ['g3', { cp: -1450 }]], { cp: 1400 }, { fen: lost })).rating, 'best');
  assert.equal(judge(mated('Rb1', [['h3', { cp: -1400 }], ['g3', { cp: -1450 }]], { mate: 1 }, { fen: lost })).rating, 'inaccuracy');
  assert.equal(judge(mated('Rb1', [['h3', { mate: -2 }], ['g3', { mate: -2 }]], { mate: 2 }, { fen: lost })).rating, 'best', 'both are mated in two');
});
test('Forced: a way of castling counts as a choice', () => {
  const c = ctx('Kh7', [['Kh7', -500]], -500, { fen: '4R1k1/5pp1/7p/8/8/8/5PPP/6K1 b - - 0 1' });
  assert.equal(judge(c).rating, 'forced');
  assert.equal(judge({ ...c, castling: 1 }).rating, 'best');
});
test('Tricky needs bait that this move put there', () => {
  // Trading queens: taking back is no temptation.
  const trade = judge(ctx('e4 d5 exd5 Qxd5 Qf3 Nf6 Qxd5', [['Nc3', 60], ['d4', 55]], 20));
  assert.equal(trade.wantsProbe, undefined); assert.equal(trade.rating, 'good');
  // The pawn on e5 hung before a6 and hangs after it.
  const before = judge(ctx('e4 e5 Nf3 a6', [['Nc6', -30], ['d6', -45]], -70));
  assert.equal(before.wantsProbe, undefined); assert.equal(before.rating, 'good');
});
test('Great is not handed out for winning the exchange', () => {
  const fen = '6k1/5ppp/8/3r4/8/1B6/5PPP/6K1 w - - 0 1';
  assert.equal(judge(ctx('Bxd5', [['Bxd5', 500], ['Bc2', -300]], 500, { fen })).rating, 'best');
});
test('Mistake and Blunder are about points, whoever moves', () => {
  for (const [line, before] of [['e4 e5 a3', [['Nf3', 100], ['Nc3', 90]]], ['e4 a6', [['e5', 100], ['c5', 90]]]] as [string, [string, number][]][]) {
    assert.equal(judge(ctx(line, before, -80)).rating, 'mistake'); assert.equal(judge(ctx(line, before, -300)).rating, 'blunder');
  }
});
test('A lead is read a little higher than the small engine gives it, the same for both sides, and never past a mate', () => {
  assert.equal(winFromCp(0), 50);
  for (const cp of [10, 80, 300, 900, 5000]) {
    const plain = 100 / (1 + Math.exp(-0.00368208 * Math.min(cp, 1500)));
    assert.ok(winFromCp(cp) >= plain - 1e-9 && winFromCp(cp) < 100);
    assert.ok(Math.abs(winFromCp(cp) + winFromCp(-cp) - 100) < 1e-9);
  }
  for (let cp = -2000; cp < 2000; cp++) assert.ok(winFromCp(cp + 1) >= winFromCp(cp), 'a better score never means a worse chance');
});
