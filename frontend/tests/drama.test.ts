import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { clocks, drama } from '../src/core/drama.ts';
import { fromFriend } from '../src/core/puzzles.ts';
import { sayable } from '../src/core/spoken.ts';
import type { GameReview, Rating, ReviewedMove } from '../src/core/types.ts';

const move = (ply: number, winBefore: number, winAfter: number, rating: Rating = 'good') => ({ ply, side: ply % 2 ? 'w' : 'b', winBefore, winAfter, rating, san: 'x' }) as ReviewedMove;
const review = (moves: ReviewedMove[]) => ({ moves }) as GameReview;

test('a still game is calm, and a lead that changes hands is not', () => {
  const calm = drama(review([1, 2, 3, 4, 5, 6].map((p) => move(p, 50, 50))));
  assert.equal(calm.mood, 'calm'); assert.equal(calm.score, 0); assert.equal(calm.turns, 0);
  // White wins, throws it away, and gets it back.
  const wild = drama(review([move(1, 50, 80), move(2, 20, 80), move(3, 20, 90), move(4, 10, 85), move(5, 15, 95), move(6, 5, 5)]));
  assert.equal(wild.mood, 'wild'); assert.equal(wild.turns, 4); assert.ok(wild.peak >= 2);
});

test('the clocks give the time of every move, with the increment, and without side lines', () => {
  const pgn = `[TimeControl "60+2"]\n\n1. e4 {[%clk 0:01:00]} (1. d4 {[%clk 0:00:01]}) e5 {[%clk 0:00:59]} 2. Nf3 {[%eval 0.3] [%clk 0:00:52]} Nc6 {[%clk 0:01:00]} 3. Bb5 {[%clk 0:00:24.5]} a6 {[%clk 0:01:01]} *`;
  const m = [1, 2, 3, 4, 5, 6].map((p) => move(p, 50, 50, p === 5 ? 'blunder' : p === 4 ? 'mistake' : 'good')), c = clocks(pgn, m)!;
  assert.deepEqual(c.spent, [2, 3, 10, 1, 29.5, 1]);
  assert.equal(c.longest, 5); assert.deepEqual(c.b.hasty, [4]); assert.equal(c.w.wrong, 29.5);
  assert.equal(clocks('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *', m), null);
});

test('notation is said in words', () => {
  assert.equal(sayable('12. Nxf6+ wins.', false), 'knight takes on f 6, check wins.');
  assert.equal(sayable('exd8=Q# was better than O-O.', false), 'pawn takes on d 8 and becomes a queen, checkmate was better than castles short.');
  assert.equal(sayable('الأفضل Qb8+', true), 'الأفضل الوزير إلى بي 8, كش');
  assert.equal(sayable('A bad move by Bob in 1858.', false), 'A bad move by Bob in 1858.');
});

test('a position from a friend is checked before it is shown', () => {
  const fen = new Chess().fen(), link = (f: string, u: string) => `${encodeURIComponent(f)}/${u}`;
  assert.equal(fromFriend(link(fen, 'e2e4'))?.line[0], 'e2e4');
  assert.equal(fromFriend(link(fen, 'e2e5')), null); assert.equal(fromFriend(link('nonsense', 'e2e4')), null); assert.equal(fromFriend(''), null); assert.equal(fromFriend('%E0%A4%A/e2e4'), null);
});
