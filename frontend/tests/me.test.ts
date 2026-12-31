import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { BADGES, digest, level, longest, mineOf, phaseOf, points, strength, sum, week, RANKS, type Deeds } from '../src/core/me.ts';
import { toMoves } from '../src/core/review.ts';
import type { GameReview, Rating } from '../src/core/types.ts';

/** A review made by hand: rating, loss and evaluation after each move. */
function game(sans: string[], notes: Record<number, { rating?: Rating; loss?: number; cp?: number; mate?: number; win?: number }>, result: string, at = 1000) {
  const c = new Chess(); sans.forEach((s) => c.move(s));
  let cp = 0;
  const moves = toMoves(c).map((m) => { const n = notes[m.ply] ?? {}; cp = n.cp ?? cp; return { ...m, rating: n.rating ?? 'good', loss: n.loss ?? 0, accuracy: 100 - (n.loss ?? 0), winBefore: n.win ?? 50, winAfter: 50, evalAfter: n.mate !== undefined ? { mate: n.mate } : { cp }, explanation: '' }; });
  const review = { moves, white: { accuracy: 80, counts: {} }, black: { accuracy: 60, counts: {} }, keyMoments: [], startEval: { cp: 0 }, made: { engine: 'x', nodes: 1, at } } as unknown as GameReview;
  return digest({ id: `g${at}`, white: 'You', black: 'Rival', result, savedAt: at, review })!;
}
// Black leaves the queen on g5 to the knight.
const HUNG = () => game(['e4', 'e5', 'Nf3', 'Qg5', 'Nxg5', 'd6'], { 4: { rating: 'blunder', loss: 45, cp: 900 } }, '1-0');

test('a hung piece is found, with the square seen from the loser\'s side', () => {
  const [m] = mineOf([HUNG()], ['rival']);
  assert.equal(m.side, 'b'); assert.equal(m.score, 0); assert.equal(m.half.fault, 'hung');
  assert.deepEqual(m.half.lost, [['b4', 9]]);
  assert.equal(sum([m]).faults[0].fault, 'hung');
  assert.equal(mineOf([HUNG()], ['You'])[0].half.fault, undefined, 'the winner has no fault');
});
test('allowing mate is told apart from losing a piece', () => {
  const d = game(['f3', 'e5', 'g4', 'Qh4#'], { 3: { rating: 'blunder', loss: 50, mate: -1 } }, '0-1');
  assert.equal(d.w.fault, 'mated');
});
test('phases follow the board and the move number', () => {
  assert.equal(phaseOf({ before: new Chess().fen(), ply: 1 }), 0);
  assert.equal(phaseOf({ before: new Chess().fen(), ply: 30 }), 1);
  assert.equal(phaseOf({ before: '4k3/8/8/8/8/8/4P3/R3K3 w - - 0 1', ply: 12 }), 2);
});
test('strength falls with what is given away, and needs enough moves', () => {
  assert.equal(strength({ cpl: 20, n: 5 }), null);
  assert.ok(strength({ cpl: 15, n: 30 })! > strength({ cpl: 60, n: 30 })!);
  assert.equal(strength({ cpl: 1000, n: 30 }), 400);
});
test('weeks do not mix, and levels and badges only grow', () => {
  const now = 30 * 864e5, mine = mineOf([game(['e4'], {}, '1-0', now - 1), game(['e4'], {}, '0-1', now - 9 * 864e5), game(['e4'], {}, '*', now - 20 * 864e5)], ['You']);
  const w = week(mine, now);
  assert.deepEqual([w.now.games, w.now.won, w.before.games, w.before.lost], [1, 1, 1, 1]);
  assert.equal(level(0).n, 1); assert.equal(level(59).n, 1); assert.equal(level(60).n, 2); assert.equal(level(180).n, 3);
  const none: Deeds = { mine: [], solved: 0, daily: 0, longest: 0, stars: 0, floors: 0, race: 0, survival: 0 };
  assert.equal(points(none), 0); assert.ok(BADGES.every((b) => b.of(none) < b.need));
  assert.equal(longest([5, 1, 2, 3, 9]), 3); assert.equal(longest([]), 0);
});

test('every badge, rank and line of My chess has its Arabic', async () => {
  const { AR_ME } = await import('../src/i18n/ar-me.ts'), { AR } = await import('../src/i18n/ar.ts'), { readFileSync } = await import('node:fs');
  const have = new Set(`${AR_ME}\n${AR}`.split('\n').map((l) => l.split('|')[0]));
  for (const r of RANKS) assert.ok(have.has(r[0]), r[0]);
  for (const b of BADGES) { assert.ok(have.has(b.name), b.name); assert.ok(have.has(b.how), b.how); }
  const page = readFileSync(new URL('../src/views/Me.tsx', import.meta.url), 'utf8');
  for (const [, s] of page.matchAll(/'([A-Z][^'\n]*\.?)'/g)) if (/ /.test(s)) assert.ok(have.has(s), s);
  for (const [, s] of page.matchAll(/>([A-Z][^<>{}\n]+)</g)) assert.ok(have.has(s.trim()), s);
});
