/** Follows a game on a real board through a camera that stands still.
 *  Nothing here knows what a piece looks like. The game starts from a known position, so each new picture only has to
 *  answer one question: which legal move changed exactly these squares? */
import { Chess, type Move } from 'chess.js';
import { homography, type Corners } from './vision.ts';

const N = 8, PER = N * N, G = 6, GPER = G * G, COLS = 64 * PER, LEN = (COLS + 64 * GPER) * 3;
/** What the camera sees, in colour: for every square 64 points on a piece that would stand there, then 36 on the square itself. a8 comes first. */
export type Look = Float32Array;
export interface View { corners: Corners; /** Quarter turns that bring a8 to the top left. */ turn: number }

/** Column and row in the picture's own grid, for a point given in the board's grid (0 to 1, a8 at 0,0). */
export function turned(x: number, y: number, turn: number): [number, number] {
  for (let i = 0; i < turn; i++) [x, y] = [1 - y, x];
  return [x, y];
}
/** How a square lies in the picture: its middle, its true width, which way is up for something that stands on it, and how much of its depth and its height the camera sees. */
export interface Stand { x: number; y: number; w: number; ax: number; ay: number; ux: number; uy: number; deep: number; tall: number }
export function stands(v: View): Stand[] {
  const map = homography(v.corners);
  return Array.from({ length: 64 }, (_, s) => {
    const at = (dx: number, dy: number) => map(...turned(((s % 8) + 0.5 + dx) / 8, ((s >> 3) + 0.5 + dy) / 8, v.turn));
    const [x, y] = at(0, 0), [a, b] = [at(0.5, 0), at(-0.5, 0)], [c, d] = [at(0, 0.5), at(0, -0.5)];
    const p = a[0] - b[0], q = c[0] - d[0], r = a[1] - b[1], t = c[1] - d[1];
    // A circle on the board looks like an ellipse. Its long side is the true width, and its short side points up and down.
    const e = p * p + q * q, f = p * r + q * t, g = r * r + t * t, m = (e + g) / 2, k = Math.hypot((e - g) / 2, f), w = Math.sqrt(m + k), deep = Math.sqrt(Math.max(0, m - k)) / w;
    const angle = Math.atan2(2 * f, e - g) / 2, ax = Math.cos(angle), ay = Math.sin(angle), up = ax >= 0 ? 1 : -1;
    return { x, y, w, ax: ax * up, ay: ay * up, ux: ay * up, uy: -ax * up, deep, tall: Math.sqrt(Math.max(0, 1 - deep * deep)) };
  });
}
/** Where each of the points lies in the picture. Worked out once for a view. */
export function points(v: View): Float32Array {
  const map = homography(v.corners), out = new Float32Array((LEN / 3) * 2); let k = 0;
  for (const q of stands(v)) for (let j = 0; j < PER; j++) {
    const a = (((j % N) + 0.5) / N - 0.5) * 0.52 * q.w, u = (-0.24 * q.deep + ((Math.floor(j / N) + 0.5) / N) * (0.48 * q.deep + 0.7 * q.tall)) * q.w;
    out[k++] = q.x + q.ax * a + q.ux * u; out[k++] = q.y + q.ay * a + q.uy * u;
  }
  for (let s = 0; s < 64; s++) for (let j = 0; j < GPER; j++) {
    const [px, py] = map(...turned(((s % 8) + 0.12 + (0.76 * ((j % G) + 0.5)) / G) / 8, ((s >> 3) + 0.12 + (0.76 * (Math.floor(j / G) + 0.5)) / G) / 8, v.turn)); out[k++] = px; out[k++] = py;
  }
  return out;
}
export function lookAt(rgba: ArrayLike<number>, w: number, h: number, at: Float32Array): Look {
  const out = new Float32Array(LEN);
  for (let i = 0, k = 0; i < at.length; i += 2) {
    const x = Math.max(1, Math.min(w - 2.001, at[i])), y = Math.max(1, Math.min(h - 2.001, at[i + 1])), a = Math.round(x), b = Math.round(y);
    // Nine pixels together, so that the grain of a dark room does not count.
    for (let c = 0; c < 3; c++) { let t = 0; for (let r = -1; r < 2; r++) for (let q = -1; q < 2; q++) t += rgba[((b + r) * w + a + q) * 4 + c]; out[k++] = t / 9; }
  }
  return out;
}

/** How tall pieces stand, in squares, with room to spare. */
export const HIGH: Record<string, number> = { p: 0.95, r: 1.15, n: 1.25, b: 1.4, q: 1.5, k: 1.65 };
/** For each square, the points that a piece of this height standing there would cover. */
export function bodies(v: View, high: number): Uint8Array[] {
  const at = points(v), R = 0.38;
  return stands(v).map((q) => {
    const out = new Uint8Array(LEN / 3);
    for (let i = 0; i < out.length; i++) {
      const dx = at[i * 2] - q.x, dy = at[i * 2 + 1] - q.y, a = (dx * q.ax + dy * q.ay) / q.w, u = (dx * q.ux + dy * q.uy) / q.w;
      if (Math.abs(a) < R) { const e = R * q.deep * Math.sqrt(1 - (a / R) ** 2) + 0.03; if (u > -e && u < e + high * q.tall) out[i] = 1; }
    }
    return out;
  });
}

const median = (v: number[]) => { const s = v.slice().sort((a, b) => a - b); return s[s.length >> 1]; };
/** How strongly each point changed, from 0 to 1. Light that changed everywhere is taken out first. A shadow darkens all colours alike and counts for a third. */
export function changes(a: Look, b: Look): Float32Array {
  const gain = [0, 1, 2].map((c) => { const r: number[] = []; for (let i = COLS; i < LEN / 3; i += 5) r.push((b[i * 3 + c] + 30) / (a[i * 3 + c] + 30)); return median(r); });
  const raw = new Float32Array(LEN / 3), dim = new Uint8Array(LEN / 3), some: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    let t = 0; const r = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const was = (a[i * 3 + c] + 30) * gain[c], is = b[i * 3 + c] + 30, d = is - was; t += d * d; r[c] = is / was; }
    raw[i] = Math.sqrt(t / 3); const hi = Math.max(...r), lo = Math.min(...r);
    if (hi < 0.97 && lo > 0.4 && hi - lo < 0.13) dim[i] = 1;
    if (i % 7 === 0) some.push(raw[i]);
  }
  const floor = Math.max(7, median(some) * 3.2);
  return raw.map((x, i) => Math.max(0, Math.min(1, (x - floor) / floor)) * (dim[i] ? 0.33 : 1));
}

export const indexOf = (sq: string) => (8 - Number(sq[1])) * 8 + 'abcdefgh'.indexOf(sq[0]);
const light = (s: number) => ((s % 8) + (s >> 3)) % 2 === 0;
/** Average colour where the body of a piece would be. */
function core(l: Look, s: number): number[] {
  const m = [0, 0, 0]; let n = 0;
  for (let r = 1; r < 6; r++) for (let q = 2; q < N - 2; q++) { const k = (s * PER + r * N + q) * 3; for (let c = 0; c < 3; c++) m[c] += l[k + c]; n++; }
  return m.map((x) => x / n);
}
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Average and roughness of the square itself: a piece has edges, an empty square has few. */
function floorOf(l: Look, s: number): { lum: number; rough: number } {
  let q = 0, all = 0; for (let c = 0; c < 3; c++) { let m = 0, t = 0; for (let j = 0; j < GPER; j++) { const x = l[(COLS + s * GPER + j) * 3 + c]; m += x; t += x * x; } m /= GPER; all += m / 3; q += Math.sqrt(Math.max(0, t / GPER - m * m)) / 3; }
  return { lum: all, rough: q };
}

/** What stands on each square: 1 for white, -1 for black. */
const army = (fen: string) => { const out: number[] = []; for (const c of fen.split(' ')[0].replace(/\//g, '')) { if (/\d/.test(c)) for (let i = 0; i < Number(c); i++) out.push(0); else out.push(c < 'a' ? 1 : -1); } return out; };
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Which way round the board lies, from a position that is known: pieces stand on rough squares, the bright army is white, and light squares are where they belong. */
export function wayRound(look: (turn: number) => Look, fen = START): { turn: number; /** The picture fits the position. */ sure: boolean; /** The light and dark squares are where they should be. */ colours: boolean } {
  const men = army(fen), of = (v: number[], k: number) => { const l = v.filter((_, s) => men[s] === k); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
  const all = [0, 1, 2, 3].map((turn) => {
    const l = look(turn), f = men.map((_, s) => floorOf(l, s)), r = f.map((x) => x.rough), lum = men.map((_, s) => core(l, s).reduce((a, b) => a + b, 0) / 3);
    const full = (of(r, 1) + of(r, -1)) / 2, open = of(r, 0), edge = of(lum, 1) - of(lum, -1);
    let c = 0; men.forEach((m, s) => { if (!m) c += f[s].lum * (light(s) ? 1 : -1); });
    return { turn, score: (full - open) / (full + open + 1), edge, c };
  });
  const worth = (a: (typeof all)[0]) => a.score + (a.edge > 0 ? 0.5 : 0) + (a.c > 0 ? 0.1 : 0), best = all.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  return { turn: best.turn, sure: best.score > 0.12 && best.edge > 8, colours: best.c > 0 };
}

const EDGE = [0.1, 0.37, 0.63, 0.9], MIDDLE = [0.33, 0.67], LINE = [0.04, 0.35, 0.65, 0.96];
/** How well the light and dark squares of the picture lie under these corners: 1 is a perfect board. Squares in the open count in full. */
function checker(grey: Float32Array, w: number, h: number, v: View, men: number[], at = EDGE): number {
  const map = homography(v.corners); let n = 0, a = 0, b = 0, aa = 0, ab = 0;
  for (let s = 0; s < 64; s++) {
    const sign = light(s) ? 1 : -1, k = men[s] ? 0.3 : 1;
    for (const dy of at) for (const dx of at) {
      const [x, y] = map(...turned(((s % 8) + dx) / 8, ((s >> 3) + dy) / 8, v.turn)), g = x < 0 || y < 0 || x >= w || y >= h ? 128 : grey[(y | 0) * w + (x | 0)];
      n += k; a += g * k; b += sign * k; aa += g * g * k; ab += g * sign * k;
    }
  }
  a /= n; b /= n; return (ab / n - a * b) / Math.sqrt((aa / n - a * a) * (1 - b * b) + 1);
}
const greyOf = (rgba: ArrayLike<number>, w: number, h: number) => { const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11; return g; };
/** Is it four corners in order, with none folded in? */
const convex = (c: Corners) => c.every((p, i) => { const q = c[(i + 1) % 4], r = c[(i + 2) % 4]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) > 0; });
/** Moves corners that are nearly right until the lines lie on the squares. */
function settle(grey: Float32Array, w: number, h: number, v: View, men: number[], reach: number, tries = 700, seed = 7): { corners: Corners; score: number } {
  let c = v.corners; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const [at, from, to, n] of [[MIDDLE, reach, reach / 8, tries], [EDGE, reach / 3, 0.25, tries]] as [number[], number, number, number][]) {
    let best = checker(grey, w, h, { corners: c, turn: v.turn }, men, at);
    for (let i = 0; i < n; i++) {
      // Sometimes the whole board, sometimes one side, sometimes one corner. The steps grow smaller.
      const step = from * (to / from) ** (i / n), kind = i % 4, one = i % 16 >> 2, dx = rnd() * step, dy = rnd() * step, t = c.map((p, q) => (kind === 0 ? [p[0] + dx, p[1] + dy] : kind === 1 ? [p[0] + rnd() * step, p[1] + rnd() * step] : kind === 2 ? (q === one || q === (one + 1) % 4 ? [p[0] + dx, p[1] + dy] : p) : q === one ? [p[0] + dx, p[1] + dy] : p)) as Corners;
      if (!convex(t)) continue; const q = checker(grey, w, h, { corners: t, turn: v.turn }, men, at); if (q > best) { best = q; c = t; }
    }
  }
  return { corners: c, score: checker(grey, w, h, { corners: c, turn: v.turn }, men) };
}
/** The last few pixels: a straight search along every way that a board can move, turn, lean or grow. */
function polish(grey: Float32Array, w: number, h: number, v: View, men: number[]): { corners: Corners; score: number } {
  let c = v.corners, best = checker(grey, w, h, v, men, LINE); const U: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  // Eight ways that do not disturb each other much, given as a shift for each corner.
  const ways = [...[0, 1].map((k) => U.map(() => (k ? [0, 1] : [1, 0]))), U.map(([a, b]) => [a, b]), U.map(([a, b]) => [-b, a]), U.map(([a]) => [a, 0]), U.map(([, b]) => [b, 0]), U.map(([a, b]) => [a * b, 0]), U.map(([a, b]) => [0, a * b]), ...[0, 1, 2, 3].flatMap((i) => [[1, 0], [0, 1]].map((d) => U.map((_, j) => (i === j ? d : [0, 0]))))];
  for (let step = Math.max(w, h) * 0.008; step > 0.1; step *= 0.6) for (let round = 0; round < 6; round++) {
    let better = false;
    for (const d of ways) for (const k of [step, -step]) { const t = c.map((p, i) => [p[0] + d[i][0] * k, p[1] + d[i][1] * k]) as Corners, q = checker(grey, w, h, { corners: t, turn: v.turn }, men, LINE); if (q > best) { best = q; c = t; better = true; } }
    if (!better) break;
  }
  return { corners: c, score: checker(grey, w, h, { corners: c, turn: v.turn }, men) };
}
/** Several searches from the same place, then a close look at the best of them. */
function exact(grey: Float32Array, w: number, h: number, v: View, men: number[], reach = 0.018): { corners: Corners; score: number } {
  const first = [7, 77, 777, 7777, 77777, 777777].map((seed) => settle(grey, w, h, v, men, Math.max(w, h) * reach, 500, seed)).sort((a, b) => b.score - a.score).slice(0, 2);
  return first.map((f) => polish(grey, w, h, { corners: f.corners, turn: v.turn }, men)).reduce((a, b) => (b.score > a.score ? b : a));
}
/** The same again from where it ended, for as long as that gets better. */
function closest(grey: Float32Array, w: number, h: number, v: View, men: number[]) {
  let e = exact(grey, w, h, v, men);
  for (let i = 0; i < 4; i++) { const next = exact(grey, w, h, { corners: e.corners, turn: v.turn }, men, 0.035); if (next.score < e.score + 0.002) break; e = next; }
  return e;
}
/** Corners that a finger put nearly right, made exact. Nothing changes when the squares are not found. */
export function snap(rgba: ArrayLike<number>, w: number, h: number, v: View, fen = START): Corners {
  const got = closest(greyOf(rgba, w, h), w, h, v, army(fen)), far = Math.max(...got.corners.map((p, i) => Math.hypot(p[0] - v.corners[i][0], p[1] - v.corners[i][1])));
  return got.score > 0.6 && far < Math.max(w, h) * 0.05 ? got.corners : v.corners;
}
/** Looks for a board that stands somewhere in the picture. With the position known it is surer; without it, only the squares speak. */
export function seek(rgba: ArrayLike<number>, w: number, h: number, fen: string | null = START): Corners | null {
  // A small copy is enough to find it.
  const k = Math.max(1, Math.round(Math.max(w, h) / 320)), sw = Math.floor(w / k), sh = Math.floor(h / k), full = greyOf(rgba, w, h), small = new Float32Array(sw * sh), men = fen ? army(fen) : Array(64).fill(0) as number[];
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let t = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) t += full[(y * k + j) * w + x * k + i]; small[y * sw + x] = t / k / k; }
  const tries: { v: View; q: number }[] = [], m = Math.min(sw, sh);
  // The board as a camera above the table would see it: from low to high, and from every side.
  for (const rise of [0.5, 0.7, 0.9, 1.15]) for (let yaw = 0; yaw < 1.5; yaw += 0.2) {
    const flat = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => { const x = a * Math.cos(yaw) - b * Math.sin(yaw), z = a * Math.sin(yaw) + b * Math.cos(yaw), far = 5 - z * Math.cos(rise); return [x / far, (z * Math.sin(rise)) / far]; });
    const wide = Math.max(...flat.map((p) => p[0])) - Math.min(...flat.map((p) => p[0]));
    for (const size of [0.55, 0.68, 0.82, 0.96]) for (const cx of [0.4, 0.5, 0.6]) for (const cy of [0.4, 0.5, 0.6]) {
      const c = flat.map(([x, y]) => [cx * sw + (x * size * m * 1.15) / wide, cy * sh + (y * size * m * 1.15) / wide]) as Corners;
      for (const turn of [0, 1]) tries.push({ v: { corners: c, turn }, q: checker(small, sw, sh, { corners: c, turn }, men, MIDDLE) });
    }
  }
  tries.sort((a, b) => b.q - a.q);
  const worth = (corners: Corners, score: number, turn = 0) => { if (!fen) return { corners, turn, score: score + 0.25 }; const way = wayRound((turn) => lookAt(rgba, w, h, points({ corners, turn })), fen); return { corners, turn: way.turn, score: score + (way.sure ? 0.3 : 0) + (way.colours ? 0.1 : 0) }; };
  const found: ReturnType<typeof worth>[] = [];
  for (const t of tries.slice(0, 40)) { const got = settle(small, sw, sh, t.v, men, 16, 500); if (got.score > 0.45) found.push(worth(got.corners.map((p) => [p[0] * k, p[1] * k]) as Corners, got.score, t.v.turn)); }
  // The best few that differ are looked at closely before one is chosen.
  const few: typeof found = [];
  for (const f of found.sort((a, b) => b.score - a.score)) if (few.length < 4 && few.every((g) => Math.max(...f.corners.map((p) => Math.min(...g.corners.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))))) > Math.max(w, h) * 0.02)) few.push(f);
  let near: (typeof found)[0] | undefined;
  for (const f of few) {
    const e = closest(full, w, h, f, men), got = worth(e.corners, e.score, f.turn); if (!near || got.score > near.score) near = got; if (near.score > 1.15) break;
  }
  return near && near.score > 0.75 ? near.corners : null;
}

/** The colour of each army, from the position at the start. */
interface Models { white: number[]; black: number[] }
function learn(l: Look, fen: string): Models {
  const men = army(fen), mean = (k: number) => { const m = [0, 0, 0], on = men.flatMap((x, s) => (x === k ? [s] : [])); for (const s of on) core(l, s).forEach((x, c) => { m[c] += x / on.length; }); return m; };
  return { white: mean(1), black: mean(-1) };
}

export interface Guess { uci: string; san: string; score: number; /** Squares' worth of change that this move does not explain. */ rest: number; /** How much the least changed of its squares did change, 0 to 1. */ least: number }
interface Point { fen: string; look: Look; uci?: string; san?: string }
export type News = { kind: 'moving' | 'same' | 'unclear' | 'lost' } | { kind: 'move'; san: string; uci: string; fixed?: string } | { kind: 'back' } | { kind: 'choose'; from: Guess[] };

export class Watcher {
  private body: Record<string, Uint8Array[]>; private models: Models; private line: Point[]; private before: Look; private still = 0; private odd = 0;
  private view: View;
  constructor(view: View, first: Look, fen = START) {
    this.view = view; this.body = Object.fromEntries(Object.entries(HIGH).map(([k, h]) => [k, bodies(view, h)])); this.models = learn(first, fen); this.line = [{ fen, look: first }]; this.before = first;
  }
  get fen() { return this.line[this.line.length - 1].fen; }
  get moves() { return this.line.slice(1).map((p) => p.uci!); }
  get sans() { return this.line.slice(1).map((p) => p.san!); }

  /** The move was put in by hand, and the picture as it is now belongs to it. */
  play(uci: string, look: Look = this.before) {
    const m = new Chess(this.fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    this.line.push({ fen: m.after, look, uci: m.lan, san: m.san }); this.odd = 0; return m.san;
  }
  undo() { if (this.line.length > 1) { this.line.pop(); this.line[this.line.length - 1].look = this.before; } }

  /** The same board and light, with another position on it: the picture as it is now belongs to that. */
  from(fen: string): Watcher { const w = new Watcher(this.view, this.before, fen); w.models = this.models; return w; }

  /** Another promotion, or another move, in place of the last one. */
  replace(uci: string) { const p = this.line.pop(); return p ? this.play(uci, p.look) : ''; }

  private score(m: Move, x: Float32Array, was: Look, now: Look): { score: number; rest: number; least: number } {
    const from = indexOf(m.from), to = indexOf(m.to), left = [from], came = [to], back = m.from[1];
    if (m.isEnPassant()) left.push(indexOf(m.to[0] + back));
    if (m.isKingsideCastle()) { left.push(indexOf('h' + back)); came.push(indexOf('f' + back)); }
    if (m.isQueensideCastle()) { left.push(indexOf('a' + back)); came.push(indexOf('d' + back)); }
    const must = [...left, ...came], cover = must.map((s) => { const k = s === from || s === to ? (s === to && m.captured && HIGH[m.captured] > HIGH[m.piece] ? m.captured : m.piece) : m.isEnPassant() ? 'p' : 'r'; return this.body[k][s]; });
    let sum = 0, least = 1; for (const s of must) { let t = 0; for (let j = s * PER; j < (s + 1) * PER; j++) t += x[j]; const k = Math.min(1, t / PER / 0.65); sum += k / must.length; least = Math.min(least, k); }
    // Every change on the board that no piece of this move could have made speaks against it.
    let rest = 0; for (let i = COLS; i < x.length; i++) if (x[i] && !cover.some((c) => c[i])) rest += x[i];
    const { white, black } = this.models, mine = m.color === 'w' ? white : black, other = m.color === 'w' ? black : white;
    let fit = 0; const turn = (s: number, near: number[], sign: number) => { const a = dist(core(was, s), near), b = dist(core(now, s), near); fit += (sign * (b - a)) / (a + b + 12) / must.length; };
    for (const s of left) turn(s, s === from || m.isKingsideCastle() || m.isQueensideCastle() ? mine : other, 1);
    for (const s of came) turn(s, mine, -1);
    return { score: sum + fit * 0.5 - (rest / GPER) * 0.7, rest: rest / GPER, least };
  }
  private best(at: Point, now: Look): { guesses: Guess[]; total: number } {
    const x = changes(at.look, now); let total = 0; for (let i = COLS; i < x.length; i++) total += x[i] / GPER;
    const guesses = new Chess(at.fen).moves({ verbose: true }).filter((m) => !m.promotion || m.promotion === 'q').map((m) => ({ uci: m.lan, san: m.san, ...this.score(m, x, at.look, now) })).sort((a, b) => b.score - a.score);
    return { guesses, total };
  }

  /** One more picture. Nothing is decided while anything on the board moves. */
  look(now: Look): News {
    const step = changes(this.before, now); let moved = 0; for (let i = 0; i < COLS; i++) moved += step[i]; const moving = moved > 24;
    this.before = now;
    if (moving) { this.still = 0; return { kind: 'moving' }; }
    if (++this.still < 2) return { kind: 'moving' };
    const here = this.line[this.line.length - 1], past = this.line[this.line.length - 2];
    const { guesses, total } = this.best(here, now);
    const [a, b] = guesses, clear = a && (!b || (a.score > 0.5 && a.score - b.score > 0.12) || (a.score > 0.3 && a.score - b.score > 0.35));
    if (total < 0.35 && !(total > 0.15 && clear && a.rest < 0.05)) {
      // The light of the room drifts, so the picture to compare with follows it slowly. A change that might be a faint move is left alone.
      if (total < 0.12) for (let i = 0; i < LEN; i++) here.look[i] += (now[i] - here.look[i]) * 0.08;
      this.odd = 0; return { kind: 'same' };
    }
    if (past) {
      const back = this.best(past, now);
      if (back.total < 0.3) { this.line.pop(); past.look = now; this.odd = 0; return { kind: 'back' }; }
      // The hand may have rested on the way, or castling came in two parts. Another move from before may tell it better.
      const other = back.guesses.find((g) => g.uci !== here.uci), own = back.guesses.find((g) => g.uci === here.uci)?.score ?? -9, next = guesses[0]?.score ?? -9;
      if (other && other.score > 0.55 && other.score > own + 0.2 && other.score > next + 0.25) {
        this.line.pop(); this.play(other.uci, now); return { kind: 'move', san: other.san, uci: other.uci, fixed: here.san };
      }
    }
    this.odd++;
    // A move that explains all of the change is taken at once. With something left over it may be a hand that rests, so that waits.
    if (clear && ((a.rest < 0.24 && a.least > 0.25) || this.odd > 6)) { this.play(a.uci, now); return { kind: 'move', san: a.san, uci: a.uci }; }
    if (total > 18) return { kind: this.odd > 10 ? 'lost' : 'moving' };
    if (this.odd < 8) return { kind: 'moving' };
    const from = guesses.filter((g) => g.score > Math.max(0, a.score - 0.3)).slice(0, 3);
    if (from.length) return { kind: 'choose', from };
    return { kind: 'unclear' };
  }
}
