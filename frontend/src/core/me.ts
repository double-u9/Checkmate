/** What your reviewed games say about you, taken together. A review is large, so only a small digest of each is kept. */
import { material, parseBoard } from './board.ts';
import type { GameReview, Rating, ReviewedMove, Side } from './types.ts';

export type Fault = 'mated' | 'missed' | 'hung' | 'opening' | 'endgame' | 'quiet';
export const PHASES = ['opening', 'middle', 'end'] as const;
export interface Half {
  acc: number;
  /** Mean accuracy in the opening, the middlegame and the endgame, where there was one. */
  phase: (number | null)[];
  /** Centipawns given away per move, outside the opening book, and over how many moves. */
  cpl: number; n: number;
  /** Pieces lost right after a weak move: square and value, seen from your side of the board. */
  lost: [square: string, value: number][];
  fault?: Fault;
  /** The highest the win chance ever was. */
  peak: number;
  counts: Partial<Record<Rating, number>>;
  top?: { san: string; rating: Rating; ply: number; after: string; to: string; from: string };
}
export interface Digest { id: string; at: number; white: string; black: string; result: string; date?: string; opening?: string; moves: number; w: Half; b: Half }

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const WEAK: Rating[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];
const SHINE: Rating[] = ['brilliant', 'great'];
const cp = (s: { cp?: number; mate?: number }) => (s.mate !== undefined ? (s.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, s.cp ?? 0)));
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const turned = (sq: string) => 'hgfedcba'['abcdefgh'.indexOf(sq[0])] + (9 - Number(sq[1]));

/** 0 opening, 1 middlegame, 2 endgame: by the move number at first, then by what is left on the board. */
export function phaseOf(m: Pick<ReviewedMove, 'before' | 'ply'>): 0 | 1 | 2 {
  const left = [...m.before.split(' ')[0].toLowerCase()].reduce((a, c) => a + (c === 'p' ? 0 : VALUE[c] ?? 0), 0);
  return left <= 26 ? 2 : m.ply <= 20 ? 0 : 1;
}

function half(r: GameReview, side: Side, result: string): Half {
  const sign = side === 'w' ? 1 : -1, all = r.moves, mine = all.filter((m) => m.side === side);
  let given = 0, n = 0;
  const lost: Half['lost'] = [];
  mine.forEach((m) => {
    if (m.rating !== 'book') { n++; const was = m.ply > 1 ? all[m.ply - 2].evalAfter : r.startEval; given += m.san.endsWith('#') ? 0 : Math.max(0, (cp(was) - cp(m.evalAfter)) * sign); }
    const next = all[m.ply];
    if (next?.captured && WEAK.includes(m.rating)) lost.push([side === 'w' ? next.to : turned(next.to), VALUE[next.captured.toLowerCase()] ?? 0]);
  });
  const won = result === (side === 'w' ? '1-0' : '0-1');
  const slip = mine.reduce<ReviewedMove | undefined>((a, m) => (m.loss > (a?.loss ?? 0) ? m : a), undefined);
  let fault: Fault | undefined;
  if (!won && slip && slip.loss >= 10) {
    const next = all[slip.ply], after = slip.evalAfter.mate;
    const taken = !!next?.captured && drop(all, slip.ply, side) >= 2;
    fault = after !== undefined && after * sign < 0 ? 'mated' : slip.rating === 'miss' ? 'missed' : taken ? 'hung' : phaseOf(slip) === 2 ? 'endgame' : slip.ply <= 20 ? 'opening' : 'quiet';
  }
  const top = [...mine].sort((a, b) => ((SHINE.indexOf(a.rating) + 3) % 3) - ((SHINE.indexOf(b.rating) + 3) % 3) || b.ply - a.ply).find((m) => SHINE.includes(m.rating));
  const counts: Half['counts'] = {};
  mine.forEach((m) => { counts[m.rating] = (counts[m.rating] ?? 0) + 1; });
  return {
    acc: r[side === 'w' ? 'white' : 'black'].accuracy, n, cpl: n ? Math.round(given / n) : 0, lost, fault, counts,
    phase: [0, 1, 2].map((k) => mean(mine.filter((m) => m.rating !== 'book' && phaseOf(m) === k).map((m) => m.accuracy))),
    peak: Math.max(0, ...mine.map((m) => m.winBefore)),
    top: top && { san: top.san, rating: top.rating, ply: top.ply, after: top.after, to: top.to, from: top.from },
  };
}
/** Material gone three half-moves after a slip, so that a plain trade does not count as a loss. */
function drop(all: ReviewedMove[], ply: number, side: Side) {
  const lead = (fen: string) => { const b = parseBoard(fen); return material(b, side) - material(b, side === 'w' ? 'b' : 'w'); };
  return lead(all[ply - 1].before) - lead(all[Math.min(all.length - 1, ply + 1)].after);
}

export function digest(g: { id: string; white: string; black: string; result: string; date?: string; savedAt: number; review?: GameReview }): Digest | null {
  const r = g.review;
  if (!r?.moves.length) return null;
  return { id: g.id, at: r.made?.at ?? g.savedAt, white: g.white, black: g.black, result: g.result, date: g.date, opening: r.opening?.name, moves: Math.ceil(r.moves.length / 2), w: half(r, 'w', g.result), b: half(r, 'b', g.result) };
}

export interface Mine { g: Digest; side: Side; half: Half; /** 1, 0.5, 0, or nothing for a game without a result. */ score?: number; against: string }
export function mineOf(all: Digest[], me: string[]): Mine[] {
  const names = new Set(me.map((n) => n.trim().toLowerCase())), out: Mine[] = [];
  for (const g of all) {
    const side: Side | undefined = names.has(g.white.trim().toLowerCase()) ? 'w' : names.has(g.black.trim().toLowerCase()) ? 'b' : undefined;
    if (side) out.push({ g, side, half: g[side], against: side === 'w' ? g.black : g.white, score: g.result === '1/2-1/2' ? 0.5 : g.result === '1-0' ? (side === 'w' ? 1 : 0) : g.result === '0-1' ? (side === 'b' ? 1 : 0) : undefined });
  }
  return out.sort((a, b) => b.g.at - a.g.at);
}

/** A rough playing strength from the centipawns given away per move. One game says little, so it is rounded to 50. */
export const strength = (h: Pick<Half, 'cpl' | 'n'>): number | null => (h.n < 8 ? null : Math.max(400, Math.min(2900, Math.round((3100 * Math.exp(-0.01 * h.cpl)) / 50) * 50)));

export interface Sum {
  games: number; won: number; drawn: number; lost: number; acc: number | null; strength: number | null;
  phase: (number | null)[]; weakest: number; heat: Record<string, number>; faults: { fault: Fault; n: number }[]; slipped: number; top?: Mine;
}
export function sum(mine: Mine[]): Sum {
  const heat: Record<string, number> = {}, f = new Map<Fault, number>();
  for (const m of mine) { for (const [sq, v] of m.half.lost) heat[sq] = (heat[sq] ?? 0) + v; if (m.half.fault) f.set(m.half.fault, (f.get(m.half.fault) ?? 0) + 1); }
  const phase = [0, 1, 2].map((k) => mean(mine.map((m) => m.half.phase[k]).filter((v): v is number => v !== null)));
  const known = phase.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== null).sort((a, b) => a.v - b.v);
  const elo = mean(mine.slice(0, 10).map((m) => strength(m.half)).filter((v): v is number => v !== null));
  return {
    games: mine.length, won: mine.filter((m) => m.score === 1).length, drawn: mine.filter((m) => m.score === 0.5).length, lost: mine.filter((m) => m.score === 0).length,
    acc: mean(mine.map((m) => m.half.acc)), strength: elo === null ? null : Math.round(elo / 50) * 50,
    phase, weakest: known.length > 1 ? known[0].i : -1, heat,
    faults: [...f].map(([fault, n]) => ({ fault, n })).sort((a, b) => b.n - a.n),
    slipped: mine.filter((m) => m.half.peak >= 85 && m.score !== undefined && m.score < 1).length,
    top: [...mine].filter((m) => m.half.top).sort((a, b) => SHINE.indexOf(a.half.top!.rating) - SHINE.indexOf(b.half.top!.rating))[0],
  };
}

/** The last seven days beside the seven before. */
export function week(mine: Mine[], now: number) {
  const day = 864e5, a = mine.filter((m) => now - m.g.at < 7 * day), b = mine.filter((m) => now - m.g.at >= 7 * day && now - m.g.at < 14 * day);
  return { now: sum(a), before: sum(b) };
}

/* Levels and badges. Everything follows from what is already kept, so nothing can get out of step. */
export interface Deeds { mine: Mine[]; solved: number; daily: number; longest: number; stars: number; floors: number; race: number; survival: number }
export const points = (d: Deeds) => d.solved * 10 + d.daily * 15 + d.stars * 20 + d.mine.length * 25 + d.mine.reduce((a, m) => a + (m.half.counts.brilliant ?? 0) * 50 + (m.half.counts.great ?? 0) * 15, 0);
/** Level n needs 60, 180, 360, 600 … points. */
export function level(p: number) { let n = 1; while (30 * n * (n + 1) <= p) n++; const from = 30 * (n - 1) * n, to = 30 * n * (n + 1); return { n, from, to, part: (p - from) / (to - from) }; }
export const RANKS = [['Pawn', 'P', 1], ['Knight', 'N', 4], ['Bishop', 'B', 7], ['Rook', 'R', 11], ['Queen', 'Q', 16], ['King', 'K', 22]] as const;
export const rankOf = (n: number) => [...RANKS].reverse().find((r) => n >= r[2])!;

export const BADGES: { id: string; name: string; how: string; piece: string; of: (d: Deeds) => number; need: number }[] = [
  { id: 'first', name: 'First light', how: 'Review a game of your own', piece: 'P', of: (d) => d.mine.length, need: 1 },
  { id: 'ten', name: 'Regular', how: 'Review 10 of your games', piece: 'N', of: (d) => d.mine.length, need: 10 },
  { id: 'fifty', name: 'Archivist', how: 'Review 50 of your games', piece: 'R', of: (d) => d.mine.length, need: 50 },
  { id: 'brilliant', name: 'Lightning', how: 'Play a Brilliant move', piece: 'Q', of: (d) => d.mine.reduce((a, m) => a + (m.half.counts.brilliant ?? 0), 0), need: 1 },
  { id: 'clean', name: 'Clean hands', how: 'Win without a mistake, a miss or a blunder', piece: 'B', of: (d) => d.mine.filter((m) => m.score === 1 && m.half.n >= 10 && !m.half.counts.mistake && !m.half.counts.miss && !m.half.counts.blunder).length, need: 1 },
  { id: 'ninety', name: 'Sharpshooter', how: 'Reach an accuracy of 90', piece: 'B', of: (d) => Math.max(0, ...d.mine.filter((m) => m.half.n >= 10).map((m) => Math.floor(m.half.acc))), need: 90 },
  { id: 'solver', name: 'Locksmith', how: 'Solve 25 puzzles', piece: 'N', of: (d) => d.solved, need: 25 },
  { id: 'hundred', name: 'Master of keys', how: 'Solve 100 puzzles', piece: 'R', of: (d) => d.solved, need: 100 },
  { id: 'three', name: 'Three in a row', how: 'Solve the daily puzzle three days running', piece: 'P', of: (d) => d.longest, need: 3 },
  { id: 'seven', name: 'A whole week', how: 'Solve the daily puzzle seven days running', piece: 'K', of: (d) => d.longest, need: 7 },
  { id: 'race', name: 'Quick eyes', how: 'Solve 10 in a race', piece: 'N', of: (d) => d.race, need: 10 },
  { id: 'survival', name: 'Survivor', how: 'Solve 12 in survival', piece: 'R', of: (d) => d.survival, need: 12 },
  { id: 'stairs', name: 'Up the stairs', how: 'Climb five floors of the Red Tower', piece: 'R', of: (d) => d.floors, need: 5 },
  { id: 'king', name: 'The new king', how: 'Climb the whole tower', piece: 'K', of: (d) => d.floors, need: 10 },
  { id: 'stars', name: 'Every star', how: 'Collect all 30 stars', piece: 'Q', of: (d) => d.stars, need: 30 },
];
/** The longest run of days in a row. */
export function longest(days: number[]): number { const has = new Set(days); let best = 0; for (const d of has) { if (has.has(d - 1)) continue; let n = 1; while (has.has(d + n)) n++; best = Math.max(best, n); } return best; }
