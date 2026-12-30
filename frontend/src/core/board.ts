/** A small mailbox board for tactical questions chess.js does not answer:
 *  what can be won on a square, what is hanging, what is being offered. */
import type { Side } from './types.ts';

export type Squares = string[]; // 64 entries, a8 first, '' when empty

export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME: Record<string, string> = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king',
};

export const other = (s: Side): Side => (s === 'w' ? 'b' : 'w');
export const sideOf = (p: string): Side => (p === p.toUpperCase() ? 'w' : 'b');
export const idx = (sq: string) => (8 - Number(sq[1])) * 8 + (sq.charCodeAt(0) - 97);
export const name = (i: number) => String.fromCharCode(97 + (i % 8)) + (8 - Math.floor(i / 8));

export function parseBoard(fen: string): Squares {
  const out: Squares = [];
  for (const ch of fen.split(' ')[0]) {
    if (ch === '/') continue;
    if (ch >= '1' && ch <= '8') for (let i = 0; i < Number(ch); i++) out.push('');
    else out.push(ch);
  }
  return out;
}

export const material = (b: Squares, side: Side) =>
  b.reduce((s, p) => (p && sideOf(p) === side && p.toLowerCase() !== 'k' ? s + VALUE[p.toLowerCase()] : s), 0);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Squares attacked by the piece on `from`. */
export function attacks(b: Squares, from: number): number[] {
  const p = b[from];
  if (!p) return [];
  const f = from % 8, r = Math.floor(from / 8), t = p.toLowerCase(), out: number[] = [];
  const add = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8 && out.push(y * 8 + x);
  if (t === 'p') { const d = sideOf(p) === 'w' ? -1 : 1; add(f - 1, r + d); add(f + 1, r + d); }
  else if (t === 'n') KNIGHT.forEach(([x, y]) => add(f + x, r + y));
  else if (t === 'k') [...DIAG, ...LINE].forEach(([x, y]) => add(f + x, r + y));
  else {
    const dirs = t === 'b' ? DIAG : t === 'r' ? LINE : [...DIAG, ...LINE];
    for (const [dx, dy] of dirs) {
      for (let x = f + dx, y = r + dy; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) {
        out.push(y * 8 + x);
        if (b[y * 8 + x]) break;
      }
    }
  }
  return out;
}

export function attackersOf(b: Squares, target: number, side: Side): number[] {
  const out: number[] = [];
  for (let i = 0; i < 64; i++) if (b[i] && sideOf(b[i]) === side && attacks(b, i).includes(target)) out.push(i);
  return out;
}

export function inCheck(b: Squares, side: Side): boolean {
  const k = b.indexOf(side === 'w' ? 'K' : 'k');
  return k >= 0 && attackersOf(b, k, other(side)).length > 0;
}

export function capture(b: Squares, from: number, to: number): Squares {
  const n = b.slice();
  const p = n[from];
  const last = Math.floor(to / 8) === (sideOf(p) === 'w' ? 0 : 7);
  n[to] = p.toLowerCase() === 'p' && last ? (sideOf(p) === 'w' ? 'Q' : 'q') : p;
  n[from] = '';
  return n;
}

/** Legal attackers of a square, cheapest first. Pins and checks are respected. */
export function legalCapturers(b: Squares, target: number, side: Side): number[] {
  return attackersOf(b, target, side)
    .filter((from) => !inCheck(capture(b, from, target), side))
    .sort((x, y) => VALUE[b[x].toLowerCase()] - VALUE[b[y].toLowerCase()]);
}

/** Material `side` nets by starting captures on `target` (0 when it does not pay). */
export function exchange(b: Squares, target: number, side: Side): number {
  const victim = b[target];
  if (!victim || sideOf(victim) === side || victim.toLowerCase() === 'k') return 0;
  const [from] = legalCapturers(b, target, side);
  if (from === undefined) return 0;
  const next = capture(b, from, target);
  const promo = VALUE[next[target].toLowerCase()] - VALUE[b[from].toLowerCase()];
  return Math.max(0, VALUE[victim.toLowerCase()] + promo - exchange(next, target, other(side)));
}

/** The best material `side` can win with a capture right now. */
export function bestCapture(b: Squares, side: Side): { square: number; gain: number } {
  let best = { square: -1, gain: 0 };
  for (let i = 0; i < 64; i++) {
    if (!b[i] || sideOf(b[i]) === side) continue;
    const gain = exchange(b, i, side);
    if (gain > best.gain) best = { square: i, gain };
  }
  return best;
}

export interface Offer {
  /** Square of the piece being given up. */
  square: string;
  piece: string;
  /** The opponent's capture, in UCI. */
  accept: string;
  /** Material down for `side` after the capture and the best immediate capture back. */
  cost: number;
}

/** The most expensive piece `side` leaves to be taken, with the opponent to move.
 *  `credit` is what `side` already collected with the move that led here. */
export function biggestOffer(b: Squares, side: Side, credit = 0): Offer | null {
  let best: Offer | null = null;
  const them = other(side);
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p || sideOf(p) !== side || 'kp'.includes(p.toLowerCase())) continue;
    for (const from of legalCapturers(b, i, them)) {
      const after = capture(b, from, i);
      const cost = VALUE[p.toLowerCase()] - bestCapture(after, side).gain - credit;
      if (!best || cost > best.cost) best = { square: name(i), piece: p.toLowerCase(), accept: name(from) + name(i), cost };
    }
  }
  return best;
}

/** Enemy pieces hit at once by the piece on `sq`, counting only targets that matter. */
export function forkTargets(b: Squares, sq: number): number[] {
  const p = b[sq];
  if (!p) return [];
  const me = sideOf(p), v = VALUE[p.toLowerCase()];
  const hits = attacks(b, sq).filter((t) => {
    const q = b[t];
    if (!q || sideOf(q) === me) return false;
    const k = q.toLowerCase();
    if (k === 'k') return true;
    if (k === 'p') return false;
    return VALUE[k] > v || attackersOf(b, t, other(me)).length === 0;
  });
  if (hits.length < 2) return [];
  // A fork that can simply be taken off the board is not a fork.
  return exchange(b, sq, other(me)) > 0 ? [] : hits;
}

export interface Pin { pinned: number; pinner: number; king: boolean }

/** Pieces of `side` pinned to their king or queen. */
export function pins(b: Squares, side: Side): Pin[] {
  const out: Pin[] = [];
  for (let from = 0; from < 64; from++) {
    const p = b[from];
    if (!p || sideOf(p) === side || !'brq'.includes(p.toLowerCase())) continue;
    const t = p.toLowerCase();
    const dirs = t === 'b' ? DIAG : t === 'r' ? LINE : [...DIAG, ...LINE];
    for (const [dx, dy] of dirs) {
      let first = -1;
      for (let x = (from % 8) + dx, y = Math.floor(from / 8) + dy; x >= 0 && x < 8 && y >= 0 && y < 8; x += dx, y += dy) {
        const i = y * 8 + x;
        if (!b[i]) continue;
        if (sideOf(b[i]) !== side) break;
        if (first < 0) { if (b[i].toLowerCase() === 'k') break; first = i; continue; }
        const back = b[i].toLowerCase();
        if (back === 'k' || (back === 'q' && t !== 'q' && VALUE[b[first].toLowerCase()] < 9)) {
          out.push({ pinned: first, pinner: from, king: back === 'k' });
        }
        break;
      }
    }
  }
  return out;
}
