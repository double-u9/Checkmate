import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { homography, type Corners } from '../src/core/vision.ts';
import { firstNames, readBoard } from '../src/core/still.ts';
import { lookAt, points, seek, snap, START, turned, Watcher, wayRound, type View } from '../src/core/watch.ts';

const W = 480, H = 360, TALL: Record<string, number> = { p: 0.7, r: 0.9, n: 1, b: 1.1, q: 1.25, k: 1.4 };
/** Draws a board from the side: flat squares, and every piece as a column with a foot, the far ones first. */
function paint(fen: string, v: View, light = 1, hand?: string): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4).fill(90), map = homography(v.corners), men = new Chess(fen).board().flatMap((r, y) => r.map((c, x) => c && { c, x, y })).filter((q) => !!q);
  const dot = (x: number, y: number, c: number[]) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) for (let i = 0; i < 3; i++) px[(y * W + x) * 4 + i] = c[i] * light + ((x * 7 + y * 13 + i) % 5) - 2; };
  for (let y = 0; y < 640; y++) for (let x = 0; x < 640; x++) { const [a, b] = map(...turned(x / 640, y / 640, v.turn)); dot(a, b, ((x / 80 | 0) + (y / 80 | 0)) % 2 ? [110, 74, 48] : [214, 180, 130]); }
  const placed = men.map((m) => { const at = (dx: number, dy: number) => map(...turned((m!.x + 0.5 + dx) / 8, (m!.y + 0.5 + dy) / 8, v.turn)), p = at(0, 0), q = at(0.5, 0), r = at(0, 0.5); return { m: m!, p, w: Math.hypot(q[0] - p[0], r[0] - p[0]) * 2, d: Math.hypot(q[1] - p[1], r[1] - p[1]) * 2 }; }).sort((a, b) => a.p[1] - b.p[1]);
  for (const { m, p, w, d } of placed) {
    const c = m.c.color === 'w' ? [236, 222, 190] : [46, 34, 30], h = TALL[m.c.type] * w * 0.75;
    for (let u = -d * 0.32; u < h; u++) { const t = Math.max(0, u / h), half = w * (0.32 - 0.16 * Math.min(1, t * 2)); for (let x = -half; x < half; x++) dot(p[0] + x, p[1] - u, c.map((k) => k * (0.8 + 0.3 * (x / half)))); }
  }
  if (hand) { const [a, b] = map(...turned(('abcdefgh'.indexOf(hand[0]) + 0.5) / 8, (8.5 - Number(hand[1])) / 8, v.turn)); for (let y = -60; y < 20; y++) for (let x = -24; x < 24; x++) dot(a + x + y * 0.3, b + y, [205, 150, 120]); }
  return px;
}
const front: Corners = [[140, 90], [340, 90], [420, 300], [60, 300]], aside: Corners = [[120, 80], [330, 95], [440, 290], [40, 280]];
function follow(corners: Corners, white: number, game: string, from = START) {
  const see = (fen: string, v: View, l?: number, h?: string) => lookAt(paint(fen, v, l, h), W, H, points(v));
  // The picture is painted one way round and has to be found that way.
  const real = { corners, turn: white }, photo = paint(from, real), way = wayRound((turn) => lookAt(photo, W, H, points({ corners, turn })), from);
  assert.deepEqual([way.turn, way.sure, way.colours], [white, true, true]);
  const w = new Watcher(real, see(from, real), from), g = new Chess(from); let light = 1;
  for (const san of game.split(' ')) {
    const m = g.move(san); light *= 1.01;
    for (const h of [m.from, m.to]) w.look(see(m.before, real, light, h));
    let said = ''; for (let i = 0; i < 9; i++) { const n = w.look(see(m.after, real, light)); if (n.kind === 'move') said = n.san; }
    assert.equal(said, m.san); assert.equal(w.fen, m.after);
  }
  return { w, see: (fen: string) => see(fen, real, light) };
}
test('a game is followed from the front, with castling, en passant and captures', () => {
  const { w, see } = follow(front, 0, 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 exd4 c4 dxc3 Bxc6 bxc6');
  assert.equal(w.sans.length, 14);
  // The last move is taken back on the board.
  const before = new Chess(); w.sans.slice(0, -1).forEach((s) => before.move(s));
  const news = [1, 2, 3, 4].map(() => w.look(see(before.fen())).kind); assert.ok(news.includes('back')); assert.equal(w.sans.length, 13);
});
test('a game is followed from the side of the table and from the other end', () => { follow(aside, 1, 'd4 d5 c4 dxc4 e4 Nf6 Bxc4 Nxe4'); follow(front, 2, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 O-O'); });
test('it starts from any position and takes a promotion', () => {
  const { w } = follow(front, 0, 'a8=Q+ Kd7', '4k3/P5pp/8/8/8/8/6PP/4K3 w - - 0 1');
  w.undo(); assert.equal(w.replace('a7a8n'), 'a8=N');
});
test('nothing is made up when the board is covered or a piece is only knocked about', () => {
  const v = { corners: front, turn: 0 }, see = (fen: string, l = 1, h?: string) => lookAt(paint(fen, v, l, h), W, H, points(v)), w = new Watcher(v, see(START));
  for (let i = 0; i < 6; i++) assert.notEqual(w.look(see(START, 1, 'd4')).kind, 'move');
  for (let i = 0; i < 6; i++) assert.notEqual(w.look(see(START, 0.8)).kind, 'move');
  assert.deepEqual(w.sans, []);
});
test('the board is found in the picture, and corners that are nearly right are made exact', () => {
  for (const [corners, turn] of [[front, 0], [aside, 3]] as [Corners, number][]) {
    const px = paint(START, { corners, turn }), off = (c: Corners) => Math.min(...[0, 1, 2, 3].map((r) => Math.max(...c.map((p, i) => Math.hypot(p[0] - corners[(i + r) % 4][0], p[1] - corners[(i + r) % 4][1])))));
    const found = seek(px, W, H); assert.ok(found); assert.ok(off(found) < 10, String(off(found)));
    assert.ok(off(snap(px, W, H, { corners: corners.map(([x, y], i) => [x + (i % 2 ? 5 : -4), y + 4]) as Corners, turn })) < 10);
  }
  assert.equal(seek(new Uint8ClampedArray(W * H * 4).fill(120), W, H), null);
});
test('one photo gives the taken squares and their colours, and guesses names at home', () => {
  for (const [fen, corners, turn] of [['r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N2NP1/PP2PPBP/R1BQ1RK1 w - - 0 1', front, 0], ['8/5pk1/6p1/8/3Q4/6P1/5PK1/3r4 b - - 0 1', aside, 1]] as [string, Corners, number][]) {
    const px = paint(fen, { corners, turn }), men = readBoard(px, W, H, corners, turn).men, real = new Chess(fen).board().flat(); let wrong = 0;
    for (let s = 0; s < 64; s++) { const m = men.find((q) => q.square === s); if (!!real[s] !== !!m || (m && (real[s]!.color === 'w') !== m.white)) wrong++; }
    assert.ok(wrong <= 2, `${wrong} squares wrong`);
  }
  const px = paint(START, { corners: front, turn: 2 }), r = readBoard(px, W, H, front); assert.equal(r.turn, 2);
  const home = (sq: string, white: boolean) => ({ square: (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]), white, high: 1, sure: 1 });
  assert.deepEqual(firstNames([home('g1', true), home('f1', true), home('e4', true), home('e8', false), home('a1', false)]).map((m) => m.code).join(''), 'KRPkr');
});
