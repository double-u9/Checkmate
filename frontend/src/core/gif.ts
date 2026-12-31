/** A small GIF89a writer. Flat drawings need few colours, so one table serves the whole picture. */
export interface Still { rgba: ArrayLike<number>; ms: number }

const key = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** The colours used most, at most 255, and a function from any colour to the nearest of them. */
export function palette(stills: Still[]) {
  const seen = new Map<number, [number, number, number, number]>();
  for (const { rgba } of stills) for (let i = 0; i < rgba.length; i += 4) {
    const k = key(rgba[i], rgba[i + 1], rgba[i + 2]), hit = seen.get(k);
    if (hit) { hit[0]++; hit[1] += rgba[i]; hit[2] += rgba[i + 1]; hit[3] += rgba[i + 2]; } else seen.set(k, [1, rgba[i], rgba[i + 1], rgba[i + 2]]);
  }
  const table = [...seen.values()].sort((a, b) => b[0] - a[0]).slice(0, 255).map(([n, r, g, b]) => [Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
  const near = new Map<number, number>();
  const of = (r: number, g: number, b: number) => {
    const k = key(r, g, b); let at = near.get(k);
    if (at === undefined) { let best = Infinity; at = 0; table.forEach((c, i) => { const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2; if (d < best) { best = d; at = i; } }); near.set(k, at); }
    return at;
  };
  return { table, of };
}

/** Packs the picture as LZW codes, in blocks of up to 255 bytes. */
function lzw(px: Uint8Array, out: number[]) {
  const clear = 256, end = 257;
  let size = 9, next = 258, dict = new Map<number, number>(), bits = 0, held = 0, block: number[] = [];
  const flush = () => { if (block.length) { out.push(block.length, ...block); block = []; } };
  const put = (code: number) => { held |= code << bits; bits += size; while (bits >= 8) { block.push(held & 255); held >>>= 8; bits -= 8; if (block.length === 255) flush(); } };
  out.push(8); put(clear);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = (cur << 8) | px[i], hit = dict.get(k);
    if (hit !== undefined) { cur = hit; continue; }
    put(cur);
    if (next === 4096) { put(clear); dict = new Map(); next = 258; size = 9; }
    else { if (next === 1 << size) size++; dict.set(k, next++); }
    cur = px[i];
  }
  put(cur); put(end);
  if (bits) block.push(held & 255);
  flush(); out.push(0);
}

export function makeGif(w: number, h: number, stills: Still[]): Uint8Array<ArrayBuffer> {
  const { table, of } = palette(stills), out: number[] = [];
  const two = (n: number) => out.push(n & 255, n >> 8);
  out.push(...[...'GIF89a'].map((c) => c.charCodeAt(0))); two(w); two(h); out.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) out.push(...(table[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  let before: Uint8Array | null = null;
  for (const { rgba, ms } of stills) {
    const px = new Uint8Array(w * h);
    for (let i = 0; i < px.length; i++) px[i] = of(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    // Only the part that changed is written.
    let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
    if (before) {
      x0 = w; y0 = h; x1 = y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[y * w + x] !== before[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x0 > x1) { x0 = y0 = x1 = y1 = 0; }
    }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, part = new Uint8Array(cw * ch);
    for (let y = 0; y < ch; y++) part.set(px.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + cw), y * cw);
    out.push(0x21, 0xf9, 4, 4); two(Math.max(2, Math.round(ms / 10))); out.push(0, 0);
    out.push(0x2c); two(x0); two(y0); two(cw); two(ch); out.push(0);
    lzw(part, out); before = px;
  }
  out.push(0x3b);
  return new Uint8Array(out);
}
