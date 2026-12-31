import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frame, landed, recap } from '../src/core/recap.ts';
import type { GameReview, Rating } from '../src/core/types.ts';

const game = (list: [Rating, number, string?][]) => ({ moves: list.map(([rating, loss, san = 'Nf3'], i) => ({ rating, san, ply: i + 1, winBefore: 60, winAfter: 60 - loss })), white: {}, black: {}, keyMoments: [] }) as unknown as GameReview;

test('five shots: cover, opening, two moments in the order they happened, end', () => {
  const r = recap(game([['book', 0], ['book', 0], ['best', 0], ['blunder', 40], ['best', 0], ['brilliant', 0], ['good', 2], ['best', 0, 'Qd8#']]));
  assert.deepEqual(r.map((s) => s.kind), ['cover', 'opening', 'turn', 'bright', 'end']);
  assert.deepEqual(r.map((s) => ('to' in s ? s.to : 0)), [0, 2, 4, 6, 0]);
});
test('a clean short game has no turning point, and never shows the same move twice', () => {
  assert.deepEqual(recap(game([['good', 0], ['good', 0], ['best', 0], ['good', 1]])).map((s) => s.kind), ['cover', 'opening', 'bright', 'end']);
  assert.deepEqual(recap(game([['blunder', 50]])).map((s) => s.kind), ['cover', 'opening', 'turn', 'end']);
});
test('every move of a shot is shown, and the last one has landed before the shot ends', () => {
  for (const s of recap(game(Array.from({ length: 30 }, (_, i) => [i < 20 ? 'book' : 'best', i === 25 ? 30 : 0] as [Rating, number])))) {
    if (!('to' in s)) continue;
    const seen = new Set<number>(); for (let t = 0; t < s.ms; t += 16) seen.add(frame(s, t).ply);
    for (let p = s.from; p <= s.to; p++) assert.ok(seen.has(p), `${s.kind} ${p}`);
    assert.ok(landed(s) < s.ms - 400); assert.deepEqual(frame(s, landed(s)), { ply: s.to, slide: 1 });
  }
});
