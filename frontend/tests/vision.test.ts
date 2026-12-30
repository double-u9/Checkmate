import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { castlingOf, fenOf, placementOf, problemWith, squaresOf } from '../src/core/position.ts';
import { findBoard, homography, loadNet, readSquares, shrink, straighten, toGray, toReading, type Corners, type Gray } from '../src/core/vision.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const NAMES = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];
/** What a certain reader would say about a position. */
const certain = (fen: string, sure = 0.99) => squaresOf(fen).map((p) => Float32Array.from(NAMES, (n) => (n === p ? sure : (1 - sure) / 12)));

/** A bare board seen at an angle, drawn point by point. */
function scene(corners: Corners, w = 480, h = 480): Gray {
  const data = new Float32Array(w * h).fill(0.35), map = homography(corners);
  for (let v = 0; v < 1; v += 1 / 1200) for (let u = 0; u < 1; u += 1 / 1200) {
    const [x, y] = map(u, v); data[Math.round(y) * w + Math.round(x)] = ((u * 8) | 0) + ((v * 8) | 0) & 1 ? 0.5 : 0.85;
  }
  return { data, w, h };
}

test('finds a tilted board, each corner in its place', () => {
  const there: Corners = [[90, 60], [420, 95], [400, 430], [60, 390]], f = findBoard(scene(there));
  assert.ok(f.score > 0.8);
  f.corners.forEach((c, i) => assert.ok(Math.hypot(c[0] - there[i][0], c[1] - there[i][1]) < 10, `corner ${i}: ${c}`));
});
test('a picture without a board gets a low score', () => {
  let s = 7; const noise = { w: 300, h: 300, data: Float32Array.from({ length: 90000 }, () => (s = (s * 16807) % 2147483647) / 2147483647) };
  assert.ok(findBoard(noise).score < 0.8);
});
test('turns a board that was photographed from the black side', () => {
  const r = toReading(certain(START).reverse());
  assert.equal(r.flipped, true);
  assert.equal(placementOf(r.squares), START.split(' ')[0]);
});
test('never invents a king, and keeps only the likelier of two', () => {
  assert.equal(toReading(certain('8/8/8/3q4/8/8/8/K7 w - - 0 1', 0.9999)).squares.includes('k'), false);
  const two = certain('k7/8/8/8/8/8/8/K6K w - - 0 1'); two[63][6] = 0.6; two[63][5] = 0.3;
  assert.deepEqual(toReading(two).squares.filter((p) => p === 'K').length, 1);
  assert.equal(toReading(two).squares[63], 'Q');
});
test('marks what it is unsure of', () => {
  const c = certain(START); c[0] = Float32Array.from(NAMES, (n) => (n === 'r' ? 0.5 : n === 'q' ? 0.5 - 1e-3 : 0));
  assert.deepEqual(toReading(c).doubt, [0]);
});
test('castling, and what is wrong with a position', () => {
  const b = squaresOf(START);
  assert.equal(fenOf(b, 'w', 'KQkq'), START);
  b[63] = ''; assert.equal(castlingOf(b), 'Qkq');
  b[4] = ''; assert.equal(problemWith(b, 'w'), 'The black king is missing.');
  assert.match(problemWith(squaresOf('k7/8/8/8/8/8/8/K6r w - - 0 1'), 'b')!, /White is in check/);
});
test('shrinking keeps the average', () => {
  const g = shrink({ w: 4, h: 2, data: Float32Array.from([0, 1, 0, 1, 1, 0, 1, 0]) }, 2);
  assert.deepEqual([g.w, g.h, ...g.data], [2, 1, 0.5, 0.5]);
});
test('the reader file loads and gives chances that add up', () => {
  const file = readFileSync(new URL('../public/data/squares.bin', import.meta.url));
  const net = loadNet(new Uint8Array(file).buffer);
  const empty = straighten(scene([[40, 40], [440, 40], [440, 440], [40, 440]]), [[40, 40], [440, 40], [440, 440], [40, 440]]);
  const chances = readSquares(net, empty);
  for (const c of chances) assert.ok(Math.abs(c.reduce((a, b) => a + b, 0) - 1) < 1e-4);
  assert.ok(chances.filter((c) => c[0] > 0.5).length >= 62, 'an empty board reads as empty');
  assert.throws(() => loadNet(new ArrayBuffer(10)));
});
test('colours become brightness', () => assert.ok(Math.abs(toGray([255, 255, 255, 255], 1, 1).data[0] - 1) < 1e-6));
