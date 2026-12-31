/** How stormy a game was, and what the clock says about it. */
import type { GameReview, ReviewedMove } from './types.ts';

export interface Drama { /** What each move changed, 0 to 100, in game order. */ swings: number[]; /** 0 (still water) to 100. */ score: number; mood: 'calm' | 'lively' | 'wild'; /** Times the lead changed hands. */ turns: number; peak: number }
export function drama(r: GameReview): Drama {
  const white = r.moves.map((m) => (m.side === 'w' ? m.winAfter : 100 - m.winAfter)), swings: number[] = [];
  r.moves.forEach((m, i) => swings.push(Math.abs(white[i] - (i ? white[i - 1] : m.side === 'w' ? m.winBefore : 100 - m.winBefore))));
  let lead = 0, turns = 0;
  for (const v of white) { const now = v >= 60 ? 1 : v <= 40 ? -1 : 0; if (now && lead && now !== lead) turns++; if (now) lead = now; }
  const sum = swings.reduce((a, b) => a + b, 0), score = Math.round(Math.min(100, sum / 4 + turns * 10));
  return { swings, score, mood: score < 25 ? 'calm' : score < 60 ? 'lively' : 'wild', turns, peak: swings.indexOf(Math.max(...swings)) + 1 };
}

const seconds = (s: string) => s.split(':').reduce((a, b) => a * 60 + Number(b), 0);
export interface Clocks { /** Seconds spent on each move, in game order. */ spent: (number | null)[]; longest: number; w: Pace; b: Pace }
export interface Pace { avg: number; /** On the moves that went wrong. */ wrong: number | null; /** Mistakes played within three seconds, or a fifth of the usual time. */ hasty: number[]; /** Mistakes after the longest thinks. */ long: number[] }
const BAD = ['mistake', 'miss', 'blunder'];

/** The time each move took, when the PGN holds the clocks. Lichess and chess.com both write them as [%clk h:mm:ss]. */
export function clocks(pgn: string, moves: ReviewedMove[]): Clocks | null {
  // Side lines are cut out, so that only the clocks of the game itself are counted.
  let depth = 0, text = '';
  for (const part of pgn.split(/(\{[^}]*\})/)) {
    if (part.startsWith('{')) { if (!depth) text += part; continue; }
    for (const c of part) if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
  }
  const clk = [...text.matchAll(/\[%clk\s+(\d+:\d+:\d+(?:\.\d+)?)\]/g)].map((m) => seconds(m[1]));
  if (clk.length < 6 || Math.abs(clk.length - moves.length) > 1) return null;
  const [, base, inc] = pgn.match(/\[TimeControl "(\d+)(?:\+(\d+))?"\]/) ?? [], add = Number(inc ?? 0);
  const spent = moves.map((_, i) => { const now = clk[i], was = i > 1 ? clk[i - 2] : base ? Number(base) : undefined; return now === undefined || was === undefined ? null : Math.max(0, Math.round((was - now + (i > 1 || base ? add : 0)) * 10) / 10); });
  const pace = (side: 'w' | 'b'): Pace => {
    const mine = moves.map((m, i) => ({ m, t: spent[i] })).filter((x): x is { m: ReviewedMove; t: number } => x.m.side === side && x.t !== null), mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const avg = mean(mine.map((x) => x.t)), bad = mine.filter((x) => BAD.includes(x.m.rating));
    return { avg, wrong: bad.length ? mean(bad.map((x) => x.t)) : null, hasty: bad.filter((x) => x.t <= Math.max(3, avg / 5)).map((x) => x.m.ply), long: bad.filter((x) => x.t >= avg * 2.5 && x.t > 10).map((x) => x.m.ply) };
  };
  const known = spent.map((t) => t ?? 0);
  return { spent, longest: known.indexOf(Math.max(...known)) + 1, w: pace('w'), b: pace('b') };
}
