import assert from 'node:assert/strict';
import test from 'node:test';
import { makeGif } from '../src/core/gif.ts';

/** Reads the pictures back, as a viewer does. */
function open(b: Uint8Array) {
  const two = (i: number) => b[i] | (b[i + 1] << 8), w = two(6), h = two(8), table = b.subarray(13, 13 + 768), screen = new Uint8Array(w * h * 3), shots: Uint8Array[] = [], times: number[] = [];
  let i = 781;
  while (b[i] !== 0x3b) {
    if (b[i] === 0x21) { if (b[i + 1] === 0xf9) times.push(two(i + 4) * 10); i += 2; while (b[i]) i += b[i] + 1; i++; continue; }
    const x0 = two(i + 1), y0 = two(i + 3), cw = two(i + 5), ch = two(i + 7); i += 11;
    const data: number[] = []; while (b[i]) { data.push(...b.subarray(i + 1, i + 1 + b[i])); i += b[i] + 1; } i++;
    let size = 9, bit = 0, dict: number[][] = [], prev: number[] | null = null; const px: number[] = [];
    const reset = () => { dict = Array.from({ length: 258 }, (_, k) => [k]); size = 9; prev = null; };
    reset();
    for (;;) {
      let code = 0; for (let k = 0; k < size; k++, bit++) code |= ((data[bit >> 3] >> (bit & 7)) & 1) << k;
      if (code === 257) break; if (code === 256) { reset(); continue; }
      const word: number[] = code < dict.length ? dict[code] : [...prev!, prev![0]];
      px.push(...word); if (prev && dict.length < 4096) dict.push([...prev, word[0]]);
      if (dict.length === 1 << size && size < 12) size++;
      prev = word;
    }
    assert.equal(px.length, cw * ch);
    px.forEach((c, k) => screen.set(table.subarray(c * 3, c * 3 + 3), ((y0 + Math.floor(k / cw)) * w + x0 + (k % cw)) * 3)); shots.push(screen.slice());
  }
  return { w, h, shots, times };
}
test('a GIF holds the same pictures that went in', () => {
  const w = 90, h = 70, paint = (f: (x: number, y: number) => number[]) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set([...f(x, y), 255], (y * w + x) * 4); return a; };
  const one = paint((x, y) => ((x * 7 + y * 13) % 11 < 5 ? [208, 16, 43] : [243, 239, 232]));
  const two = paint((x, y) => (x > 20 && x < 50 && y > 10 && y < 30 ? [11, 11, 12] : (x * 7 + y * 13) % 11 < 5 ? [208, 16, 43] : [243, 239, 232]));
  // Every colour of a wide spread, which fills the code table and starts it again.
  const noise = paint((x, y) => [((x * 31 + y * 17) % 6) * 48, ((x * 5 + y * 47) % 6) * 48, ((x * y) % 6) * 48]);
  const got = open(makeGif(w, h, [{ rgba: one, ms: 700 }, { rgba: two, ms: 40 }, { rgba: two, ms: 500 }, { rgba: noise, ms: 900 }]));
  assert.deepEqual([got.w, got.h, got.times], [w, h, [700, 40, 500, 900]]);
  [one, two, two, noise].forEach((src, n) => { for (let k = 0; k < w * h; k++) for (let ch = 0; ch < 3; ch++) assert.ok(Math.abs(got.shots[n][k * 3 + ch] - src[k * 4 + ch]) < 9, `picture ${n}, dot ${k}`); });
});
