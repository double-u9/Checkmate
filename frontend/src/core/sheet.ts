/** Reads a score sheet: the moves of a game written by hand. No single letter is trusted. Every cell is compared with the
 *  moves the rules allow there, whole games are weighed against each other, and each move that somebody confirms teaches
 *  the reader how this person writes. */
import { Chess } from 'chess.js';
import { conv, homography, loadNet, type Corners, type Gray, type Net } from './vision.ts';

const CW = 176, CH = 56, SIDE = 24;
export const LETTERS = 'KQRBNabcdefgh12345678xO=';
/** The network that reads one sign. It was trained on drawn signs by backend/ml/training/train_signs.py. */
export const loadSigns = (buf: ArrayBuffer): Net => loadNet(buf, [[1, 16, 9], [16, 32, 9], [32, 64, 9], [577, 25, 1]]);

export interface Ink { on: Uint8Array; w: number; h: number }
/** What the network makes of one sign: how unlikely each letter is, and its own picture of the shape, to compare hands. */
export interface Sign { cost: Float32Array; shape: Float32Array }
export interface Known { sign: string; look: Sign }

function lookOf(net: Net, ink: Ink, x0: number, x1: number, tallest: number, a: number, b: number): Sign | null {
  const { on, w } = ink; let top = ink.h, end = -1, left = w, right = -1;
  for (let y = 0; y < ink.h; y++) for (let x = x0; x < x1; x++) if (on[y * w + x] >= a && on[y * w + x] <= b) { if (y < top) top = y; end = y; if (x < left) left = x; if (x > right) right = x; }
  if (end < 0) return null;
  const s = Math.max(right - left + 1, end - top + 1) / 20, cx = (left + right + 1) / 2, cy = (top + end + 1) / 2, f = SIDE * 4;
  let x = new Float32Array(SIDE * SIDE).fill(-0.5);
  for (let j = 0; j < f; j++) { const yy = Math.floor(cy + ((j + 0.5) / 4 - SIDE / 2) * s); if (yy < top || yy > end) continue; for (let i = 0; i < f; i++) { const xx = Math.floor(cx + ((i + 0.5) / 4 - SIDE / 2) * s); if (xx >= left && xx <= right && on[yy * w + xx] >= a && on[yy * w + xx] <= b) x[(j >> 2) * SIDE + (i >> 2)] += 1 / 8; } }
  for (let k = 0, n = SIDE; k < 3; k++, n >>= 1) x = conv(x, n, net[k]) as Float32Array<ArrayBuffer>;
  const high = Math.min(1.6, (end - top + 1) / tallest), l = net[3], cost = new Float32Array(l.o); let best = -Infinity, sum = 0, size = 0;
  for (let o = 0; o < l.o; o++) { let v = l.b[o] + l.w[o * 577 + 576] * high; for (let k = 0; k < 576; k++) v += l.w[o * 577 + k] * x[k]; cost[o] = v; best = Math.max(best, v); }
  for (const v of cost) sum += Math.exp(v - best); for (let o = 0; o < l.o; o++) cost[o] = Math.min(7, best + Math.log(sum) - cost[o]);
  for (const v of x) size += v * v; size = Math.sqrt(size) || 1; for (let k = 0; k < x.length; k++) x[k] /= size;
  return { cost, shape: x };
}
const apart = (a: Sign, b: Sign) => { let dot = 0; for (let i = 0; i < a.shape.length; i++) dot += a.shape[i] * b.shape[i]; return 1 - dot; };

/** The writing in one cell, cut into slices. In `ink`, every point has the number of its slice, counted from one. A sign is made of one to three slices side by side. */
export interface Cell { ink: Ink; cuts: [number, number][]; tall: number; looks: Map<number, Sign | null> }

export function cellOf(gray: Gray): Cell {
  const { w, h, data } = gray, n = w * h, sorted = Float32Array.from(data).sort(), paper = sorted[Math.floor(n * 0.75)], dark = sorted[Math.floor(n * 0.01)], limit = paper - Math.max(24, (paper - dark) * 0.42), on = new Uint8Array(n);
  for (let i = 0; i < n; i++) on[i] = data[i] < limit ? 1 : 0;
  // The printed lines of the table: long runs near the edge. Writing that crosses them stays.
  const wipe = (len: number, count: number, at: (i: number, k: number) => number, edge: number) => { for (let i = 0; i < count; i++) { if (i > edge && i < count - edge) continue; let c = 0; for (let k = 0; k < len; k++) c += on[at(i, k)]; if (c < len * 0.5) continue; for (let k = 0; k < len; k++) { const a = i > 1 ? on[at(i - 2, k)] : 0, b = i < count - 2 ? on[at(i + 2, k)] : 0; if (!(a && b)) on[at(i, k)] = 0; } } };
  for (let pass = 0; pass < 2; pass++) { wipe(w, h, (y, x) => y * w + x, h * 0.2); wipe(h, w, (x, y) => y * w + x, w * 0.08); }
  const seen = new Uint8Array(n), stack: number[] = [], parts: { x0: number; x1: number; y0: number; y1: number; n: number; px: number[] }[] = [];
  for (let i = 0; i < n; i++) if (on[i] && !seen[i]) {
    const p = { x0: w, x1: 0, y0: h, y1: 0, n: 0, px: [] as number[] }; stack.push(i); seen[i] = 1;
    while (stack.length) { const j = stack.pop()!, x = j % w, y = (j - x) / w; p.px.push(j); p.n++; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy, q = yy * w + xx; if (xx >= 0 && yy >= 0 && xx < w && yy < h && on[q] && !seen[q]) { seen[q] = 1; stack.push(q); } } }
    parts.push(p);
  }
  const keep = parts.filter((p) => p.n >= 14 && !(p.y1 < h * 0.16 || p.y0 > h * 0.86 || p.x1 < w * 0.03 || p.x0 > w * 0.97) && !(p.x1 - p.x0 > w * 0.6 && p.y1 - p.y0 < 6)), ink: Ink = { on: new Uint8Array(n), w, h };
  const high = keep.map((p) => p.y1 - p.y0 + 1).sort((a, b) => b - a), tall = high[Math.min(1, high.length - 1)] ?? 0;
  if (!keep.length || tall < h * 0.18) return { ink: { on: new Uint8Array(n), w, h }, cuts: [], tall: 0, looks: new Map() };
  const cuts: [number, number][] = [], put = (px: number[]) => { let a = w, b = 0; for (const j of px) { a = Math.min(a, j % w); b = Math.max(b, j % w); ink.on[j] = cuts.length + 1; } cuts.push([a, b + 1]); };
  const split = (px: number[]) => {
    let a = w, b = 0; for (const j of px) { a = Math.min(a, j % w); b = Math.max(b, j % w); }
    const wide = b - a + 1, big = wide > tall * 0.95; if (wide < tall * 0.45 || cuts.length > 12) { put(px); return; }
    // Cut at the thinnest place, along the slant of the hand, and let the moves decide whether the cut was right.
    let best = 0, lean = 0, low = Infinity;
    for (const k of [0, 0.15, 0.3, 0.45, -0.12]) {
      const amount = new Uint8Array(w * 2), at = (j: number) => Math.round((j % w) + (Math.floor(j / w) - h / 2) * k) + (w >> 1); let from = w * 2, to = 0; for (const j of px) { const x = at(j); amount[x]++; from = Math.min(from, x); to = Math.max(to, x); }
      for (let x = from + Math.round(tall * 0.2); x <= to - tall * 0.2; x++) { const v = amount[x] + Math.abs(x - (from + to) / 2) * 0.03 + Math.abs(k) * 0.5; if (v < low) { low = v; best = x; lean = k; } }
    }
    if (low > tall * (big ? 0.4 : 0.22)) { put(px); return; }
    const side = (j: number) => Math.round((j % w) + (Math.floor(j / w) - h / 2) * lean) + (w >> 1) < best, l = px.filter(side), r = px.filter((j) => !side(j)), next = big ? split : put; next(l); next(r);
  };
  // Dots and specks go with the sign they stand over or under.
  const signs: typeof keep = []; for (const p of keep.sort((a, b) => a.x0 + a.x1 - b.x0 - b.x1)) signs.push(p);
  for (const p of signs.filter((q) => q.y1 - q.y0 < tall * 0.3 && q.x1 - q.x0 < tall * 0.25)) { const near = signs.find((q) => q !== p && q.y1 - q.y0 >= tall * 0.3 && q.x0 <= p.x0 && q.x1 >= p.x1); if (near) { near.px.push(...p.px); signs.splice(signs.indexOf(p), 1); } }
  for (const p of signs) split(p.px);
  return { ink, cuts, tall, looks: new Map() };
}
const lookAt = (net: Net, c: Cell, i: number, n: number) => { const k = i * 4 + n; let l = c.looks.get(k); if (l === undefined) { l = lookOf(net, c.ink, Math.min(...c.cuts.slice(i, i + n).map((q) => q[0])), Math.max(...c.cuts.slice(i, i + n).map((q) => q[1])), c.tall, i + 1, i + n); c.looks.set(k, l); } return l; };

/** Cuts the marked columns out of the picture: `rows` lines, White on the left and Black on the right. */
export function cellsOf(g: Gray, corners: Corners, rows: number): Cell[] {
  const map = homography(corners), out: Cell[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) out.push(cellOf(cutOut(g, map, r / rows, c / 2, 1 / rows, 0.5)));
  return out;
}
export function cutOut(g: Gray, map: (x: number, y: number) => [number, number], top: number, left: number, high: number, wide: number, w = CW, h = CH): Gray {
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0; for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.75]]) { const [px, py] = map(left + ((x + dx) / w) * wide, top + ((y + dy) / h) * high), xx = Math.min(g.w - 2, Math.max(0, px)), yy = Math.min(g.h - 2, Math.max(0, py)), ix = Math.floor(xx), iy = Math.floor(yy), fx = xx - ix, fy = yy - iy, i = iy * g.w + ix; v += (g.data[i] * (1 - fx) + g.data[i + 1] * fx) * (1 - fy) + (g.data[i + g.w] * (1 - fx) + g.data[i + g.w + 1] * fx) * fy; }
    data[y * w + x] = v / 2;
  }
  return { data, w, h };
}

/** The ways a move is written down. */
export function spellings(san: string): string[] {
  const s = san.replace(/[+#]/g, ''); if (s.startsWith('O')) return [s.replace(/-/g, '')];
  const out = [s]; if (s.includes('x')) out.push(s.replace('x', '')); for (const v of [...out]) if (v.includes('=')) out.push(v.replace('=', '')); return out;
}

export class Reader {
  known: Known[] = [];
  private cost = new Map<Cell, { signs: Map<number, Float32Array>; words: Map<string, number> }>();
  private net: Net;
  constructor(net: Net) { this.net = net; }
  private memo(c: Cell) { let m = this.cost.get(c); if (!m) this.cost.set(c, m = { signs: new Map(), words: new Map() }); return m; }
  private signCosts(c: Cell, i: number, n: number) {
    const m = this.memo(c).signs, k = i * 4 + n; let r = m.get(k); if (r) return r;
    const l = lookAt(this.net, c, i, n); r = l ? l.cost.slice() : new Float32Array(25).fill(7); m.set(k, r); if (!l) return r;
    // A sign that this person has written before in the same shape is known, whatever the network thinks of it.
    for (const t of this.known) { const o = LETTERS.indexOf(t.sign), d = 0.2 + apart(l, t.look) * 14; if (d < r[o]) r[o] = d; }
    return r;
  }
  /** How badly this text fits the writing, per sign. The slices each sign takes are chosen on the way. */
  fit(c: Cell, text: string, path?: [number, number][]): number {
    const words = this.memo(c).words, had = words.get(text); if (had !== undefined && !path) return had;
    const n = c.cuts.length, m = text.length, best: Float64Array[] = Array.from({ length: m + 1 }, () => new Float64Array(n + 1).fill(Infinity)), from: Int8Array[] = Array.from({ length: m + 1 }, () => new Int8Array(n + 1)); best[0][0] = 0;
    // A dash or a speck between two signs is not a sign.
    const low = c.cuts.map(([a, b], q) => { let top = c.ink.h, end = 0; for (let y = 0; y < c.ink.h; y++) for (let x = a; x < b; x++) if (c.ink.on[y * c.ink.w + x] === q + 1) { top = Math.min(top, y); end = y; } return end - top < c.tall * 0.3; });
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (best[j][i] < Infinity) {
      if (low[i] && best[j][i] + 0.3 < best[j][i + 1]) { best[j][i + 1] = best[j][i] + 0.3; from[j][i + 1] = 0; }
      for (let k = 1; k <= 3 && i + k <= n; k++) {
        const wide = Math.max(...c.cuts.slice(i, i + k).map((q) => q[1])) - c.cuts[i][0]; if (k > 1 && wide > c.tall * 1.45) break;
        // A gap inside a sign is unlikely.
        let gap = 0; for (let q = i + 1; q < i + k; q++) gap += Math.max(0, c.cuts[q][0] - c.cuts[q - 1][1]) / c.tall;
        const v = best[j][i] + this.signCosts(c, i, k)[LETTERS.indexOf(text[j])] + gap * 4 + (k - 1) * 0.1; if (v < best[j + 1][i + k]) { best[j + 1][i + k] = v; from[j + 1][i + k] = k; }
      }
    }
    // A check, a mate or a remark may follow the move. Signs that find no ink cost more.
    let r = Infinity, end = n; for (let i = 0; i <= n; i++) { const v = best[m][i] + (n - i) * 1.8; if (v < r) { r = v; end = i; } }
    if (r === Infinity) { r = m * 6; end = -1; }
    if (path) for (let j = m, i = end; j > 0 && i > 0;) { const k = from[j][i]; if (!k) { i--; continue; } path.unshift([i - k, k]); i -= k; j--; }
    words.set(text, r); return r;
  }
  /** How well a move fits a cell. Smaller is better. */
  move(c: Cell, san: string) { return Math.min(...spellings(san).map((s) => this.fit(c, s))); }
  /** Learns the signs of a move that is certain. */
  learn(c: Cell, san: string) {
    const word = spellings(san).sort((a, b) => this.fit(c, a) - this.fit(c, b))[0], path: [number, number][] = []; this.fit(c, word, path);
    if (path.length === word.length) path.forEach(([i, k], j) => { const look = lookAt(this.net, c, i, k), same = this.known.filter((t) => t.sign === word[j]); if (!look || same.some((t) => t.look === look)) return; if (same.length > 11) this.known.splice(this.known.indexOf(same[0]), 1); this.known.push({ sign: word[j], look }); });
    this.cost.clear();
  }
  reset(known: Known[]) { this.known = known; this.cost.clear(); }
}

export interface Read { san: string; /** The other moves that would fit, the best first, with the chosen one among them. */ like: string[]; /** Far enough ahead of every other move. */ sure: boolean }
/** Moves that somebody has confirmed, by their place in the game. */
export type Fixed = Map<number, string>;
interface Way { game: Chess; cost: number; sans: string[]; last: number }

/** The whole game that fits the sheet best. A wrong move makes the moves after it impossible, so later cells mend earlier ones. */
export async function readGame(reader: Reader, cells: Cell[], start: string[] = [], pause: (at: number) => Promise<boolean> = async () => true, fixed: Fixed = new Map(), width = 14): Promise<Read[] | null> {
  const base = new Chess(); for (const s of start) base.move(s);
  let ways: Way[] = [{ game: base, cost: 0, sans: [], last: 0 }], end = cells.length, bad: Way[] | null = null;
  while (end > 0 && !cells[end - 1].cuts.length) end--;
  for (let i = start.length; i < end; i++) {
    if (!(await pause(i))) return null;
    const next: { way: Way; san: string; cost: number; add: number }[] = [], c = cells[i], told = fixed.get(i);
    // A confirmed move that a line cannot play rules that line out, unless none can play it.
    const can = told ? ways.filter((w) => w.game.moves().includes(told)) : [], from = can.length ? can : ways;
    for (const way of from) for (const san of can.length ? [told!] : way.game.moves()) { const add = c.cuts.length ? reader.move(c, san) : 5; next.push({ way, san, cost: way.cost + add, add }); }
    if (!next.length) break;
    next.sort((a, b) => a.cost - b.cost); const got = new Set<string>(), out: Way[] = [];
    for (const n of next) {
      if (out.length >= width || n.cost > next[0].cost + 14) break;
      const game = new Chess(n.way.game.fen()); game.move(n.san); const key = game.fen().split(' ').slice(0, 4).join(' '); if (got.has(key)) continue; got.add(key);
      out.push({ game, cost: n.cost, sans: [...n.way.sans, n.san], last: n.add });
    }
    // One word may be spoilt. After two in a row that fit nothing, the reading stops before them.
const poor = !can.length && out[0].last > 3.4 * Math.max(3, spellings(out[0].sans[out[0].sans.length - 1])[0].length);
    if (poor && (bad || i === end - 1)) { ways = bad ?? ways; break; }
    bad = poor ? ways : null;
    ways = out;
  }
  const best = ways[0], game = new Chess(); for (const s of start) game.move(s);
  return best.sans.map((san, k) => {
    const c = cells[start.length + k], all = game.moves().map((m) => ({ m, v: c.cuts.length ? reader.move(c, m) : 5 })).sort((a, b) => a.v - b.v), mine = all.find((x) => x.m === san)!.v, other = all.find((x) => x.m !== san)?.v ?? 9;
    const rival = Math.min(...ways.filter((w) => w.sans[k] !== san).map((w) => w.cost - best.cost), 9);
    game.move(san);
    const need = 2.2, ahead = Math.max(other - mine, 0), sure = fixed.get(start.length + k) === san || c.cuts.length > 0 && mine < 1.3 * spellings(san)[0].length && ahead > need && rival > need;
    return { san, like: [san, ...all.filter((x) => x.m !== san).slice(0, 5).map((x) => x.m)], sure };
  });
}
/** Every legal move at one place of the game, the best fitting first. */
export function rank(reader: Reader, cell: Cell | undefined, before: string[]): string[] {
  const game = new Chess(); for (const s of before) game.move(s);
  const all = game.moves(); return cell?.cuts.length ? all.map((m) => ({ m, v: reader.move(cell, m) })).sort((a, b) => a.v - b.v).map((x) => x.m) : all;
}
/** Reads twice: the moves that are certain the first time teach the second reading. */
export async function readSheet(reader: Reader, cells: Cell[], start: string[] = [], pause?: (at: number) => Promise<boolean>, fixed?: Fixed): Promise<Read[] | null> {
  const one = await readGame(reader, cells, start, pause, fixed, 8); if (!one) return null;
  const known = [...reader.known]; one.forEach((r, i) => { if (r.sure) reader.learn(cells[start.length + i], r.san); });
  const two = await readGame(reader, cells, start, pause, fixed);
  // Only what somebody confirmed stays in the memory of the hand.
  reader.reset(known); return two;
}

/** How many lines the marked table has, from the printed lines that come back at the same distance. */
export function countRows(g: Gray, corners: Corners): number | null {
  const H = 720, W = 160, flat = cutOut(g, homography(corners), 0, 0, 1, 1, W, H), row = new Float32Array(H); let mean = 0;
  for (let y = 0; y < H; y++) { const v = flat.data.subarray(y * W, (y + 1) * W).slice().sort(); row[y] = v[W >> 1]; }
  // Only what is darker than the lines around it counts, so a shadow over the page does not.
  const line = row.map((v, y) => { let m = 0; for (let k = -6; k <= 6; k++) m = Math.max(m, row[Math.min(H - 1, Math.max(0, y + k))]); return m - v; }); for (const v of line) mean += v / H;
  let best = 0, at = 0; for (let n = 8; n <= 60; n++) { let s = 0; for (let k = 0; k <= n; k++) { const y = Math.round((k / n) * (H - 1)); let m = 0; for (let d = -3; d <= 3; d++) m = Math.max(m, line[Math.min(H - 1, Math.max(0, y + d))]); s += Math.min(m, 40); } s = s / (n + 1) + n * 0.02; if (s > best) { best = s; at = n; } }
  return best > mean * 2.2 && best > 6 ? at : null;
}
