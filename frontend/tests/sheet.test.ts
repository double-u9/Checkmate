import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { cellOf, countRows, loadSigns, Reader, readSheet, spellings, type Ink } from '../src/core/sheet.ts';
import { draw } from './hand.ts';

const file = readFileSync(new URL('../public/data/signs.bin', import.meta.url)), net = loadSigns(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);

const rng = (s: number) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const GAME = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ');
/** A cell with a move written by a made-up hand that has its own forms, slant, width and shake. */
function written(san: string, seed: number, hand: number, line = true) {
  const r = rng(seed), h = rng(hand), form: Record<string, number> = {}; for (const c of 'KQRBNabcdefgh12345678xO=') form[c] = Math.floor(h() * 3);
  const slant = h() * 0.25, wide = 0.6 + h() * 0.25, ink: Ink = { on: new Uint8Array(176 * 56), w: 176, h: 56 }; let x = 12;
  for (const c of spellings(san)[0]) x = draw(ink, c, x, 11 + r() * 3, 31 + r() * 4, { form: form[c], slant: slant + (r() - 0.5) * 0.06, wide: wide * (0.92 + r() * 0.16), thick: 3.2, shake: () => (r() - 0.5) * 2.4 }) + 4 + r() * 3;
  const data = new Float32Array(176 * 56); for (let i = 0; i < data.length; i++) data[i] = (ink.on[i] ? 60 : 215) + (r() - 0.5) * 24;
  if (line) for (let i = 0; i < 176; i++) data[176 * 54 + i] = data[176 + i] = 90;
  return cellOf({ data, w: 176, h: 56 });
}
const nothing = () => cellOf({ data: Float32Array.from({ length: 176 * 56 }, (_, i) => 215 + (i % 7)), w: 176, h: 56 });

test('a whole sheet is read, and what is called sure is right', async () => {
  let right = 0, all = 0, wrongSure = 0, sure = 0;
  for (const hand of [3, 8, 21]) {
    const cells = [...GAME.map((s, i) => written(s, i * 7 + hand, hand)), nothing(), nothing()], read = (await readSheet(new Reader(net), cells))!;
    GAME.forEach((s, i) => { all++; if (read[i]?.san === s) right++; if (read[i]?.sure) { sure++; if (read[i].san !== s) wrongSure++; } });
    assert.ok(read.length <= GAME.length);
  }
  assert.ok(right / all > 0.96, `${right} of ${all}`); assert.ok(sure / all > 0.9); assert.ok(wrongSure <= 1);
});
test('a corrected move changes what comes after it, and the hand is learned', async () => {
  const cells = GAME.map((s, i) => written(s, i * 13 + 5, 77)), reader = new Reader(net), before = reader.fit(cells[2], 'Nf3');
  for (let i = 0; i < 8; i++) reader.learn(cells[i], GAME[i]);
  assert.ok(reader.fit(cells[2], 'Nf3') <= before); assert.ok(reader.known.length > 5);
  const read = (await readSheet(reader, cells, GAME.slice(0, 8)))!; assert.equal(read[0].san, GAME[8]);
});
test('a confirmed move stays, and an impossible one is not forced', async () => {
  const cells = GAME.slice(0, 10).map((s, i) => written(s, i + 40, 9)), read = (await readSheet(new Reader(net), cells, [], undefined, new Map([[4, 'c4'], [6, 'Qh8']])))!;
  assert.equal(read[4].san, 'c4'); assert.equal(read[4].sure, true); assert.notEqual(read[6]?.san, 'Qh8');
});
test('an empty sheet gives no moves', async () => { assert.deepEqual(await readSheet(new Reader(net), [nothing(), nothing()]), []); });
test('the printed lines tell how many rows there are', () => {
  for (const rows of [20, 25, 30]) { const w = 400, h = 900, data = new Float32Array(w * h).fill(210); for (let r = 0; r <= rows; r++) for (let x = 0; x < w; x++) for (const d of [0, 1]) data[Math.min(h - 1, Math.round((r / rows) * (h - 2)) + d) * w + x] = 90; assert.equal(countRows({ data, w, h }, [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]]), rows); }
});
