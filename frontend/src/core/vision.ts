/**
 * Reads a chess board from a picture. No server, no library: find the board, straighten it,
 * then let a small network (public/data/squares.bin, trained by backend/ml/training) name each square.
 */
export interface Gray { data: Float32Array; w: number; h: number }
export type Point = [number, number];
/** Top left, top right, bottom right, bottom left. */
export type Corners = [Point, Point, Point, Point];

const SIDE = 256;
const CLASSES = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];

export function toGray(rgba: ArrayLike<number>, w: number, h: number): Gray {
  const data = new Float32Array(w * h);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) data[i] = (rgba[j] * 0.299 + rgba[j + 1] * 0.587 + rgba[j + 2] * 0.114) / 255;
  return { data, w, h };
}

/** Area average, so thin lines fade instead of flickering. */
export function shrink(g: Gray, longest: number): Gray {
  const k = Math.max(g.w, g.h) / longest;
  if (k <= 1) return g;
  const w = Math.max(1, Math.round(g.w / k)), h = Math.max(1, Math.round(g.h / k)), data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * g.h) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * g.h) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * g.w) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * g.w) / w));
      let s = 0;
      for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) s += g.data[b * g.w + a];
      data[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return { data, w, h };
}

function at(g: Gray, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x <= g.w - 1 && y <= g.h - 1)) return NaN;
  const x0 = Math.min(g.w - 2, x | 0), y0 = Math.min(g.h - 2, y | 0), fx = x - x0, fy = y - y0, i = y0 * g.w + x0, d = g.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + g.w] * (1 - fx) + d[i + g.w + 1] * fx) * fy;
}

/** Maps the unit square onto four corners. */
export function homography([a, b, c, d]: Corners) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dx3 = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], dy3 = a[1] - b[1] + c[1] - d[1];
  const den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  const A = b[0] - a[0] + g * b[0], B = d[0] - a[0] + h * d[0], D = b[1] - a[1] + g * b[1], E = d[1] - a[1] + h * d[1];
  return (u: number, v: number): Point => { const w = g * u + h * v + 1; return [(A * u + B * v + a[0]) / w, (D * u + E * v + a[1]) / w]; };
}

/**
 * How much four corners look like a chess board, from -1 to 1. Neighbouring squares are compared
 * near their edges, where pieces rarely reach: every pair should step from light to dark.
 */
function boardness(g: Gray, corners: Corners, reach: number): number {
  const map = homography(corners), v = new Float32Array(64);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    let s = 0;
    for (const [a, b] of [[-reach, -reach], [reach, -reach], [reach, reach], [-reach, reach]]) { const p = map((c + 0.5 + a) / 8, (r + 0.5 + b) / 8); s += at(g, p[0], p[1]); }
    v[r * 8 + c] = s / 4;
  }
  return steps(v);
}
function steps(v: Float32Array): number {
  let sum = 0, all = 0;
  for (let i = 0; i < 64; i++) {
    const r = i >> 3, c = i & 7, sign = (r + c) & 1 ? -1 : 1;
    if (c < 7) { const d = (v[i] - v[i + 1]) * sign; sum += d; all += Math.abs(d); }
    if (r < 7) { const d = (v[i] - v[i + 8]) * sign; sum += d; all += Math.abs(d); }
  }
  return sum / (all + 112 * 0.012);
}

export interface Found { corners: Corners; score: number }
const SAME_COLOUR = [[1, 1, 1, 1], [-1, -1, -1, -1], [1, -1, 1, -1], [-1, 1, -1, 1], [2, 0, 2, 0], [-2, 0, -2, 0], [0, 2, 0, 2], [0, -2, 0, -2]];
/** Finds the board. `score` near 1 is certain; below about 0.75 the corners need a person. */
export function findBoard(full: Gray): Found {
  const tiny = shrink(full, 176), mid = shrink(full, 720), toMid = mid.w / tiny.w;
  let best: Found = { corners: middle(mid), score: -1 };
  for (const angles of [[0], [-4, 4, -8, 8, -13, 13, -19, 19]]) {
    for (const seed of seeds(tiny, angles)) {
      const f = settle(mid, seed.map(([x, y]) => [(x + 0.5) * toMid - 0.5, (y + 0.5) * toMid - 0.5]) as Corners);
      if (f.score > best.score) best = f;
    }
    // A skewed board often settles one square off. Try the neighbours, and a board one square larger or smaller.
    // When it already looks right, only a diagonal or a double step can still hide: they keep light on light.
    for (let again = 0; best.score > 0.4 && best.score < 0.985 && again < 4; again++) {
      const map = homography(best.corners), from = best;
      for (const [l, t, r, b] of best.score < 0.93 ? [...SAME_COLOUR, [1, 0, 1, 0], [-1, 0, -1, 0], [0, 1, 0, 1], [0, -1, 0, -1], [-1, 0, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [-1, -1, 1, 1], [1, 1, -1, -1]] : SAME_COLOUR) {
        const f = settle(mid, [map(l / 8, t / 8), map(1 + r / 8, t / 8), map(1 + r / 8, 1 + b / 8), map(l / 8, 1 + b / 8)]);
        if (f.score > best.score) best = f;
      }
      if (best === from) break;
    }
    if (best.score > 0.93) break;
  }
  const up = full.w / mid.w;
  return { score: best.score, corners: best.corners.map(([x, y]) => [x * up, y * up]) as Corners };
}

function middle(g: Gray): Corners {
  const s = Math.min(g.w, g.h) * 0.8, x = (g.w - s) / 2, y = (g.h - s) / 2;
  return [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
}

function seeds(g: Gray, angles: number[]): Corners[] {
  const hits: { x: number; y: number; s: number; a: number; q: number }[] = [], v = new Float32Array(64), d = g.data, n = g.w * g.h;
  for (const deg of angles) {
    const a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), spread = Math.abs(cos) + Math.abs(sin);
    for (let s = 4.5; s * 8 * spread <= Math.min(g.w, g.h) + 1; s *= 1.035) {
      const half = 4 * s * spread, o1 = new Int32Array(64), o2 = new Int32Array(64), move = Math.max(1, Math.round(s / 7));
      for (let i = 0; i < 64; i++) {
        const put = (k: number) => { const u = ((i & 7) - 3.5 + k) * s, w = ((i >> 3) - 3.5 + k) * s; return Math.round(u * cos - w * sin) + g.w * Math.round(u * sin + w * cos); };
        o1[i] = put(-0.34); o2[i] = put(0.34);
      }
      for (let y = Math.ceil(half - 0.5); y <= g.h - half; y += move) for (let x = Math.ceil(half - 0.5); x <= g.w - half; x += move) {
        const p = y * g.w + x;
        for (let i = 0; i < 64; i++) { const j = p + o1[i], k = p + o2[i]; v[i] = j >= 0 && k >= 0 && j < n && k < n ? d[j] + d[k] : 0; }
        const q = steps(v);
        if (q > 0.45) hits.push({ x, y, s, a, q });
      }
    }
  }
  hits.sort((p, q) => q.q - p.q);
  const kept: typeof hits = [];
  for (const h of hits) { if (kept.length >= 7) break; if (kept.every((k) => Math.hypot(k.x - h.x, k.y - h.y) > h.s || Math.abs(k.s / h.s - 1) > 0.1)) kept.push(h); }
  return kept.map(({ x, y, s, a }) => {
    const c = Math.cos(a) * 4 * s, z = Math.sin(a) * 4 * s;
    return [[x - c + z, y - z - c], [x + c + z, y + z - c], [x + c - z, y + z + c], [x - c - z, y - z + c]];
  });
}

/** Nudges the board, then each corner on its own, until nothing improves. */
function settle(g: Gray, start: Corners): Found {
  const rate = (c: Corners) => { const a = boardness(g, c, 0.3), b = boardness(g, c, 0.42), e = boardness(g, c, 0.47); return Number.isNaN(e) ? -1 : a * 0.2 + b * 0.4 + e * 0.4; };
  let c = start, best = rate(c);
  const side = Math.hypot(start[1][0] - start[0][0], start[1][1] - start[0][1]) / 8;
  for (let step = side * 0.5; step > side * 0.012; step *= 0.62) {
    for (let again = 0; again < 6; again++) {
      const before = best;
      const attempt = (f: (p: Point, i: number) => Point) => { const n = c.map(f) as Corners, q = rate(n); if (q > best + 1e-5) { best = q; c = n; } };
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) attempt((p) => [p[0] + dx * step, p[1] + dy * step]);
      for (const k of [1, -1]) {
        attempt((p, i) => [p[0] + (i === 1 || i === 2 ? k : -k) * step, p[1] + (i > 1 ? k : -k) * step]);
        attempt((p, i) => [p[0] + (i > 1 ? k : -k) * step, p[1] + (i === 1 || i === 2 ? -k : k) * step]);
        for (let j = 0; j < 4; j++) for (const [x, y] of [[1, 0], [0, 1]]) {
          attempt((p, i) => (i === j ? [p[0] + k * x * step, p[1] + k * y * step] : p));
          attempt((p, i) => (i === j || i === (j + 1) % 4 ? [p[0] + k * x * step, p[1] + k * y * step] : p));
        }
      }
      if (best - before < 1e-4) break;
    }
  }
  return { corners: c, score: best };
}

/** The board cut out and pulled straight, 256 by 256. */
export function straighten(g: Gray, corners: Corners): Gray {
  const side = Math.max(...corners.map((p, i) => Math.hypot(p[0] - corners[(i + 1) % 4][0], p[1] - corners[(i + 1) % 4][1])));
  // Shrink first when the picture is much larger than what we keep, or fine detail turns to noise.
  const k = Math.min(1, (SIDE * 1.6) / side), src = k < 1 ? shrink(g, Math.max(g.w, g.h) * k) : g, f = src.w / g.w;
  const map = homography(corners.map(([x, y]) => [x * f, y * f]) as Corners), data = new Float32Array(SIDE * SIDE);
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    let s = 0, n = 0;
    for (const a of [0.25, 0.75]) for (const b of [0.25, 0.75]) { const p = map((x + a) / SIDE, (y + b) / SIDE), v = at(src, p[0], p[1]); if (v === v) { s += v; n++; } }
    data[y * SIDE + x] = n ? s / n : 0.5;
  }
  return { data, w: SIDE, h: SIDE };
}

type Layer = { w: Float32Array; b: Float32Array; i: number; o: number };
export type Net = Layer[];
const SHAPE = [[1, 24, 9], [24, 48, 9], [48, 96, 9], [96, 128, 9], [512, 13, 1]];
export function loadNet(buf: ArrayBuffer, shape = SHAPE): Net {
  const raw = new Uint16Array(buf); let p = 0;
  const take = (n: number) => { const f = new Float32Array(n); for (let k = 0; k < n; k++) f[k] = half(raw[p++]); return f; };
  const net = shape.map(([i, o, k]) => ({ i, o, w: take(i * o * k), b: take(o) }));
  if (p !== raw.length) throw new Error('The file of the picture reader is damaged.');
  return net;
}
function half(x: number): number {
  const s = x & 0x8000 ? -1 : 1, e = (x >> 10) & 31, m = x & 1023;
  return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024);
}

/** Convolution 3x3, ReLU, then 2x2 maximum. */
export function conv(x: Float32Array, n: number, l: Layer): Float32Array {
  const z = n + 2, padded = new Float32Array(z * z), sums = new Float32Array(l.o * n * n), m = n >> 1, out = new Float32Array(l.o * m * m);
  for (let i = 0; i < l.i; i++) {
    for (let y = 0; y < n; y++) padded.set(x.subarray((i * n + y) * n, (i * n + y + 1) * n), (y + 1) * z + 1);
    for (let o = 0; o < l.o; o++) {
      const k = (o * l.i + i) * 9, w = l.w, a = w[k], b = w[k + 1], c = w[k + 2], d = w[k + 3], e = w[k + 4], f = w[k + 5], g = w[k + 6], h = w[k + 7], j = w[k + 8];
      for (let y = 0, q = o * n * n; y < n; y++) for (let p = y * z, end = p + n; p < end; p++, q++)
        sums[q] += a * padded[p] + b * padded[p + 1] + c * padded[p + 2] + d * padded[p + z] + e * padded[p + z + 1] + f * padded[p + z + 2] + g * padded[p + 2 * z] + h * padded[p + 2 * z + 1] + j * padded[p + 2 * z + 2];
    }
  }
  for (let o = 0; o < l.o; o++) for (let y = 0; y < m; y++) for (let c = 0; c < m; c++) {
    const q = o * n * n + 2 * y * n + 2 * c;
    out[(o * m + y) * m + c] = Math.max(0, Math.max(sums[q], sums[q + 1], sums[q + n], sums[q + n + 1]) + l.b[o]);
  }
  return out;
}

/** Chances for the 13 classes on each of the 64 squares, top left first. */
export function readSquares(net: Net, board: Gray): Float32Array[] {
  let mean = 0, dev = 0; const d = board.data;
  for (const v of d) mean += v; mean /= d.length;
  for (const v of d) dev += (v - mean) ** 2; dev = Math.sqrt(dev / d.length) + 1e-4;
  return Array.from({ length: 64 }, (_, i) => {
    let x = new Float32Array(32 * 32);
    for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) x[r * 32 + c] = (d[((i >> 3) * 32 + r) * SIDE + (i & 7) * 32 + c] - mean) / dev;
    for (let k = 0, n = 32; k < 4; k++, n >>= 1) x = conv(x, n, net[k]) as Float32Array<ArrayBuffer>;
    const l = net[4], y = new Float32Array(13); let top = -Infinity, sum = 0;
    for (let o = 0; o < 13; o++) { let s = l.b[o]; for (let k = 0; k < 512; k++) s += l.w[o * 512 + k] * x[k]; y[o] = s; top = Math.max(top, s); }
    for (let o = 0; o < 13; o++) sum += y[o] = Math.exp(y[o] - top);
    return y.map((v) => v / sum);
  });
}

export interface Reading {
  /** 64 letters, a8 first, already turned so that White is at the bottom. */
  squares: string[];
  /** Squares the reader is unsure of. */
  doubt: number[];
  /** True when the picture showed Black at the bottom. */
  flipped: boolean;
}
/** Turns chances into a position. Chess rules settle close calls: one king a side, no pawns on the last ranks. */
export function toReading(chances: Float32Array[]): Reading {
  const p = chances.map((c, i) => { const q = c.slice(); if (i < 8 || i > 55) q[1] = q[7] = 0; return q; });
  const pick = p.map((q) => q.indexOf(Math.max(...q)));
  for (const king of [6, 12]) {
    const have = pick.map((c, i) => (c === king ? i : -1)).filter((i) => i >= 0).sort((a, b) => p[b][king] - p[a][king]);
    for (const i of have.slice(1)) { p[i][king] = 0; pick[i] = p[i].indexOf(Math.max(...p[i])); }
    if (!have.length) { // Take the likeliest square, but only when the reader saw something king-like there.
      let b = 0; for (let i = 1; i < 64; i++) if (p[i][king] > p[b][king]) b = i;
      if (p[b][king] > 0.03) pick[b] = king;
    }
  }
  const row = (cls: number) => { const r = pick.flatMap((c, i) => (c === cls ? [i >> 3] : [])); return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null; };
  const lean = [[1, 7, 1], [6, 12, 0.5]].reduce((s, [w, b, k]) => { const x = row(w), y = row(b); return x === null || y === null ? s : s + (x - y) * k; }, 0);
  const flipped = lean < -0.01;
  const squares = pick.map((c) => CLASSES[c]), doubt = pick.flatMap((c, i) => (chances[i][c] < 0.8 ? [i] : []));
  return flipped ? { squares: squares.reverse(), doubt: doubt.map((i) => 63 - i).reverse(), flipped } : { squares, doubt, flipped };
}
