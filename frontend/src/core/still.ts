/** Reads one photo of wooden pieces: which squares are taken, by which colour, and how tall the piece is.
 *  The board itself is known once its corners are, so everything that does not look like bare board has to be a piece.
 *  The reader looks for the fewest standing pieces that explain all of it. */
import { homography, type Corners } from './vision.ts';
import { stands, turned, type View } from './watch.ts';

const D = 10, T = 20, SLOPE = 0.5, MIX = 0.5;
interface Dot { x: number; y: number; s: number; c: [number, number, number] }
export interface Man { square: number; white: boolean; /** Height in squares. */ high: number; /** 0 to 1. */ sure: number }

/** How little each point of the board looks like bare wood, from 0 to 1. */
function strange(dots: Dot[], spots: { u: number; v: number }[]): { odd: Float32Array; bare: Float32Array } {
  const out = new Float32Array(dots.length), bare = new Float32Array(dots.length);
  for (const parity of [0, 1]) {
    const mine = dots.map((d, i) => i).filter((i) => dots[i].s >= 0 && ((dots[i].s % 8) + (dots[i].s >> 3)) % 2 === parity); let use = mine;
    let fit: number[][] = [], spread = 20;
    for (let round = 0; round < 8; round++) {
      // Light falls off over the board, so the colour of the wood is a slope and not one number.
      fit = [0, 1, 2].map((c) => slope(use.map((i) => [1, spots[i].u, spots[i].v]), use.map((i) => dots[i].c[c])));
      const off = mine.map((i) => ({ i, d: Math.hypot(...[0, 1, 2].map((c) => dots[i].c[c] - (fit[c][0] + fit[c][1] * spots[i].u + fit[c][2] * spots[i].v))) })).sort((a, b) => a.d - b.d);
      use = off.slice(0, Math.floor(off.length * 0.5)).map((o) => o.i); spread = off[Math.floor(off.length * 0.35)].d;
    }
    const limit = Math.max(12, spread * 2);
    for (const i of mine) {
      const want = [0, 1, 2].map((c) => fit[c][0] + fit[c][1] * spots[i].u + fit[c][2] * spots[i].v), d = Math.hypot(...want.map((x, c) => dots[i].c[c] - x)), r = want.map((x, c) => (dots[i].c[c] + 8) / (x + 8)), hi = Math.max(...r), lo = Math.min(...r);
      const shade = hi < 0.97 && lo > 0.45 && hi - lo < 0.14;
      bare[i] = d / limit;
      out[i] = Math.max(0, Math.min(1, (d - limit * 0.6) / (limit * 0.8))) * (shade ? 0.5 : 1);
    }
  }
  return { odd: out, bare };
}
/** Least squares for three unknowns. */
function slope(x: number[][], y: number[]): number[] {
  const m = [0, 1, 2].map((a) => [...[0, 1, 2].map((b) => x.reduce((t, r) => t + r[a] * r[b], a === b ? 1e-6 : 0)), x.reduce((t, r, i) => t + r[a] * y[i], 0)]);
  for (let i = 0; i < 3; i++) { for (let k = i + 1; k < 3; k++) { const f = m[k][i] / m[i][i]; for (let j = i; j < 4; j++) m[k][j] -= f * m[i][j]; } }
  const out = [0, 0, 0]; for (let i = 2; i >= 0; i--) out[i] = (m[i][3] - out.reduce((t, v, j) => (j > i ? t + m[i][j] * v : t), 0)) / m[i][i];
  return out;
}

export const HEIGHTS = [0.65, 0.85, 1.05, 1.3, 1.55];
export function readPieces(rgba: ArrayLike<number>, w: number, h: number, v: View): Man[] {
  const map = homography(v.corners), all = stands(v), dots: Dot[] = [], spots: { u: number; v: number }[] = [];
  const seen = (x: number, y: number): [number, number, number] => { const a = Math.max(1, Math.min(w - 2, Math.round(x))), b = Math.max(1, Math.min(h - 2, Math.round(y))), o: [number, number, number] = [0, 0, 0]; for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) for (let c = 0; c < 3; c++) o[c] += rgba[((b + q) * w + a + r) * 4 + c] / 9; return o; };
  for (let s = 0; s < 64; s++) for (let j = 0; j < D * D; j++) { const u = ((s % 8) + 0.06 + (0.88 * ((j % D) + 0.5)) / D) / 8, t = ((s >> 3) + 0.06 + (0.88 * (Math.floor(j / D) + 0.5)) / D) / 8, [x, y] = map(...turned(u, t, v.turn)); dots.push({ x, y, s, c: seen(x, y) }); spots.push({ u, v: t }); }
  const { odd: plain, bare } = strange(dots, spots); let odd = plain; const N = dots.length;
  // What a piece of each height on each square would hide.
  const mask = all.map((q) => HEIGHTS.map((high) => {
    const on: number[] = [];
    for (let i = 0; i < N; i++) {
      const dx = dots[i].x - q.x, dy = dots[i].y - q.y, a = (dx * q.ax + dy * q.ay) / q.w, u = (dx * q.ux + dy * q.uy) / q.w; if (Math.abs(a) > 0.34 || u > 2.2 || u < -0.5) continue;
      // Wide at the foot and slimmer above.
      const top = high * q.tall, half = u < 0.18 ? 0.33 : 0.3 - 0.13 * Math.min(1, u / Math.max(0.3, top)); if (Math.abs(a) > half) continue;
      const e = 0.33 * q.deep * Math.sqrt(Math.max(0, 1 - (a / 0.34) ** 2)); if (u > -e && u < top + e * 0.4) on.push(i);
    }
    return on;
  }));
  // Fewest pieces, most explained. Pieces are put down, taken off and made taller or shorter for as long as that helps.
  let count = new Uint8Array(N); const at = new Int8Array(64).fill(-1), PRICE = D * D * 0.05;
  const gain = (s: number, k: number, sign: number) => { let g = 0; for (const i of mask[s][k]) if (count[i] === (sign > 0 ? 0 : 1)) g += odd[i] - 0.4; return g; };
  const put = (s: number, k: number, sign: number) => { for (const i of mask[s][k]) count[i] += sign; at[s] = sign > 0 ? k : -1; };
  const solve = () => { for (let round = 0; round < 400; round++) {
    let best = 0.5, act: [number, number] | null = null;
    for (let s = 0; s < 64; s++) {
      const was = at[s]; let base = 0; if (was >= 0) { base = gain(s, was, -1) - PRICE; put(s, was, -1); if (-base > best) { best = -base; act = [s, -1]; } }
      for (let k = 0; k < HEIGHTS.length; k++) if (k !== was) { const g = gain(s, k, 1) - PRICE - base; if (g > best) { best = g; act = [s, k]; } }
      if (was >= 0) put(s, was, 1);
    }
    if (!act) break;
    if (at[act[0]] >= 0) put(act[0], at[act[0]], -1); if (act[1] >= 0) put(act[0], act[1], 1);
  } };
  solve();
  // Now that some pieces are known, so are the colours of both armies, and the picture is read again with them.
  let tones: { c: number[]; white: boolean }[] = [];
  for (let again = 0; again < 1; again++) {
    const men = all.flatMap((_, s) => { if (at[s] < 0) return []; const l = mask[s][at[s]].filter((i) => count[i] === 1 && odd[i] > 0.5).map((i) => dots[i].c), m = l.map(grey).sort((a, b) => a - b); return m.length > 4 ? [{ l, lum: m[m.length >> 1] }] : []; });
    if (men.length < 2) break;
    const cut = split(men.map((m) => m.lum));
    tones = [true, false].flatMap((white) => means(men.filter((m) => m.lum > cut === white).flatMap((m) => m.l), 5).map((c) => ({ c, white })));
    odd = plain.map((was, i) => { const d = Math.min(...tones.map((t) => Math.hypot(t.c[0] - dots[i].c[0], t.c[1] - dots[i].c[1], t.c[2] - dots[i].c[2]))) / T; return was * (1 - MIX) + MIX * Math.max(0, Math.min(1, 0.5 + (bare[i] - d) * SLOPE)); });
    count = new Uint8Array(N); at.fill(-1); solve();
  }
  return all.flatMap((_, s) => {
    if (at[s] < 0) return [];
    const own = mask[s][at[s]].filter((i) => count[i] === 1 && odd[i] > 0.5); let vote = 0;
    for (const i of own) { let best = 1e9, white = false; for (const t of tones) { const d = Math.hypot(t.c[0] - dots[i].c[0], t.c[1] - dots[i].c[1], t.c[2] - dots[i].c[2]); if (d < best) { best = d; white = t.white; } } vote += white ? 1 : -1; }
    return [{ square: s, white: vote > 0, high: HEIGHTS[at[s]], sure: Math.max(0, Math.min(1, (gain(s, at[s], -1) / (D * D * 0.2)) * Math.min(1, (Math.abs(vote) / (own.length || 1)) * 2))) }];
  });
}
const grey = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
/** The value that parts a list in two where the parts lie furthest from each other. */
function split(list: number[]): number {
  const v = list.slice().sort((a, b) => a - b); let cut = v[0] - 1, far = -1;
  for (let i = 1; i < v.length; i++) { const a = v.slice(0, i), b = v.slice(i), x = a.reduce((t, y) => t + y, 0) / a.length, y = b.reduce((t, z) => t + z, 0) / b.length, d = a.length * b.length * (y - x) ** 2; if (d > far) { far = d; cut = (v[i - 1] + v[i]) / 2; } }
  return cut;
}
/** A few colours that stand for many. */
function means(points: number[][], k: number): number[][] {
  if (!points.length) return [];
  const sorted = points.slice().sort((a, b) => grey(a) - grey(b)); let mid = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)]);
  for (let round = 0; round < 8; round++) {
    const sum = mid.map(() => [0, 0, 0, 0]);
    for (const p of points) { let best = 0, d = 1e9; mid.forEach((m, i) => { const q = Math.hypot(m[0] - p[0], m[1] - p[1], m[2] - p[2]); if (q < d) { d = q; best = i; } }); sum[best][0] += p[0]; sum[best][1] += p[1]; sum[best][2] += p[2]; sum[best][3]++; }
    mid = sum.map((q, i) => (q[3] ? [q[0] / q[3], q[1] / q[3], q[2] / q[3]] : mid[i]));
  }
  return mid;
}

export interface Taken { square: number; code: string; sure: boolean }
/** Which way round the board lies when nobody said so: a1 is dark, and White stands more on its own side. */
export function readBoard(rgba: ArrayLike<number>, w: number, h: number, corners: Corners, turn?: number): { turn: number; men: Man[] } {
  if (turn === undefined) {
    const map = homography(corners), sums: number[][] = [[], []];
    for (let s = 0; s < 64; s++) for (const [a, b] of [[0.15, 0.85], [0.85, 0.85], [0.5, 0.88], [0.5, 0.5]]) { const [x, y] = map(((s % 8) + a) / 8, ((s >> 3) + b) / 8), i = (Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))) * 4; sums[((s % 8) + (s >> 3)) % 2].push(grey([rgba[i], rgba[i + 1], rgba[i + 2]])); }
    const [even, odd] = sums.map((l) => l.sort((a, b) => a - b)[l.length >> 1]); turn = even >= odd ? 0 : 1;
    const men = readPieces(rgba, w, h, { corners, turn }), row = (white: boolean) => { const l = men.filter((m) => m.white === white); return l.length ? l.reduce((t, m) => t + (m.square >> 3), 0) / l.length : 3.5; };
    if (row(true) >= row(false)) return { turn, men };
    turn += 2; return { turn, men: men.map((m) => ({ ...m, square: 63 - m.square })).sort((a, b) => a.square - b.square) };
  }
  return { turn, men: readPieces(rgba, w, h, { corners, turn }) };
}
/** A first guess at the names. A camera cannot tell worn wooden pieces apart, but a piece on its home square is most likely the one that began there. */
export function firstNames(men: Man[]): Taken[] {
  const on = new Map(men.map((m) => [m.square, m]));
  return men.map((m) => {
    const rank = m.square >> 3, file = m.square % 8, home = m.white ? 7 : 0, mine = (f: number) => on.get(home * 8 + f)?.white === m.white; let kind = 'p';
    if (rank === home) {
      const king = mine(4) ? 4 : mine(6) ? 6 : mine(2) ? 2 : -1;
      kind = file === king ? 'k' : king === 4 ? 'rnbqkbnr'[file] : (king === 6 && file === 5) || (king === 2 && file === 3) ? 'r' : 'rnbqrbnr'[file];
    } else if (rank === 7 - home) kind = 'r';
    return { square: m.square, code: m.white ? kind.toUpperCase() : kind, sure: m.sure > 0.35 };
  });
}
