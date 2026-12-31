/** Puzzles: the ones that ship with the app, and the ones made of the mistakes in your own games. */
import { Chess, type Move } from 'chess.js';
import type { GameReview, Rating, ReviewedMove, Side } from './types.ts';

/** A line of public/data/puzzles.json. `fen` stands before the move that allowed the puzzle. */
export interface Stored { fen: string; lead: string; line: string[]; goal: 'mate' | 'win'; gain: number; level: 1 | 2 | 3 }

export interface Puzzle {
  id: string;
  /** The position to solve. */
  fen: string;
  side: Side;
  /** The move that led here, and the position it was played in. */
  lead?: { fen: string; uci: string };
  /** Your move, the answer, your move, and so on. It starts and ends with yours. */
  line: string[];
  goal: 'mate' | 'win' | 'better';
  /** More than one move can be right, so the engine decides. */
  open?: boolean;
  level?: 1 | 2 | 3;
  /** For a puzzle from your own game: what you played then, and in which game. */
  was?: { san: string; uci: string; rating: Rating; loss: number; before: number; game: string; ply: number; against: string; date?: string };
}

const play = (g: Chess, uci: string): Move => g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const sideOf = (fen: string) => fen.split(' ')[1] as Side;

export function fromStored(p: Stored): Puzzle {
  const g = new Chess(p.fen);
  play(g, p.lead);
  return { id: `b:${p.fen.split(' ')[0]}`, fen: g.fen(), side: g.turn(), lead: { fen: p.fen, uci: p.lead }, line: p.line, goal: p.goal, level: p.level };
}

/** How many of your moves a mate takes, or 0 when the puzzle is not about mate. */
export const mateIn = (p: Pick<Puzzle, 'goal' | 'line'>) => (p.goal === 'mate' ? (p.line.length + 1) / 2 : 0);

const SLIPS: Rating[] = ['mistake', 'miss', 'blunder'];
/** What a saved game must have to be a source of puzzles. */
export interface Played { id: string; white: string; black: string; date?: string; review?: GameReview }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The names in reviewed games, the most frequent first. */
export function players(games: Played[]): string[] {
  const n = new Map<string, { name: string; count: number }>();
  for (const g of games) for (const name of g.review ? [g.white, g.black] : []) {
    const k = name.trim().toLowerCase(), had = n.get(k);
    if (had) had.count++; else n.set(k, { name, count: 1 });
  }
  return [...n.values()].sort((a, b) => b.count - a.count).map((x) => x.name);
}

/** Your mistakes as puzzles, the newest game first. A position where all was lost already teaches little, so it stays out. */
export function fromGames(games: Played[], me: string[]): Puzzle[] {
  const out: Puzzle[] = [];
  for (const g of games) {
    if (!g.review) continue;
    for (const side of ['w', 'b'] as const) {
      const [mine, theirs] = side === 'w' ? [g.white, g.black] : [g.black, g.white];
      if (!me.some((n) => same(n, mine))) continue;
      g.review.moves.forEach((m: ReviewedMove, i, all) => {
        if (m.side !== side || !SLIPS.includes(m.rating) || !m.best || m.best.uci === m.uci || m.winBefore < 20) return;
        const lead = all[i - 1];
        const mate = m.best.line.findIndex((s) => s.endsWith('#'));
        out.push({
          id: `m:${m.before.split(' ').slice(0, 4).join(' ')}`, fen: m.before, side, line: [m.best.uci], goal: mate === 0 ? 'mate' : 'better',
          lead: lead && { fen: lead.before, uci: lead.uci },
          was: { san: m.san, uci: m.uci, rating: m.rating, loss: m.loss, before: m.winBefore, game: g.id, ply: m.ply, against: theirs, date: g.date },
        });
      });
    }
  }
  // The same slip in two games is one puzzle.
  return out.filter((p, i) => out.findIndex((q) => q.id === p.id) === i);
}

/** A position sent by a friend: the board, and the move to find. Nothing when either makes no sense. */
export function fromFriend(code: string): Puzzle | null {
  const [fen = '', uci = ''] = code.split('/').length === 2 ? code.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } }) : [];
  try { const g = new Chess(fen), side = g.turn(); play(g, uci); return { id: `f:${fen}`, fen, side, line: [uci], goal: g.isCheckmate() ? 'mate' : 'better', open: true }; } catch { return null; }
}

/** Whether a move answers the puzzle. Any mate is as good as the one in the book. */
export function answers(p: Puzzle, fen: string, uci: string, at: number): boolean {
  if (uci === p.line[at]) return true;
  const g = new Chess(fen);
  try { play(g, uci); } catch { return false; }
  return p.goal === 'mate' && g.isCheckmate();
}

/* Days. A day is the date on your own calendar, so the puzzle changes at your midnight. */
export const dayOf = (d: Date) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const FIRST_DAY = dayOf(new Date(2027, 0, 1));
/** The same puzzle for everyone on the same date. */
export const dailyIndex = (day: number, count: number) => (((day - FIRST_DAY) % count) + count) % count;

/** Days in a row up to today. Today still counts as open until it is over. */
export function streak(solved: number[], today: number): number {
  const has = new Set(solved);
  let d = has.has(today) ? today : today - 1, n = 0;
  while (has.has(d)) { n++; d--; }
  return n;
}

/* Coming back: right answers move a puzzle further away, a wrong one brings it back tomorrow. */
export interface Memory { step: number; due: number }
const GAPS = [1, 3, 7, 21];
export function remember(old: Memory | undefined, clean: boolean, today: number): Memory {
  // A puzzle done before its day changes nothing for the better.
  if (clean && old && old.due > today) return old;
  const step = clean ? Math.min((old?.step ?? 0) + 1, GAPS.length + 1) : 0;
  return { step, due: today + (clean ? GAPS[Math.min(step, GAPS.length) - 1] : 1) };
}
export const learned = (m: Memory | undefined) => (m?.step ?? 0) > GAPS.length;

/** What to practise now: what is due, the longest waiting first, then what was never tried. */
export function queue(all: Puzzle[], memory: Record<string, Memory>, today: number): Puzzle[] {
  const due = all.filter((p) => memory[p.id] && !learned(memory[p.id]) && memory[p.id].due <= today).sort((a, b) => memory[a.id].due - memory[b.id].due);
  return [...due, ...all.filter((p) => !memory[p.id])];
}

/** Puzzles for a race, from easy to hard, in an order of its own each time. */
export function raceOrder(all: Puzzle[], random: () => number): Puzzle[] {
  const mixed = all.map((p) => ({ p, r: random() })).sort((a, b) => a.r - b.r).map((x) => x.p);
  const by = (l: number) => mixed.filter((p) => (p.level ?? 2) === l);
  const [easy, middle, hard] = [by(1), by(2), by(3)];
  return [...easy.slice(0, 8), ...middle.slice(0, 10), ...hard.slice(0, 10), ...middle.slice(10), ...hard.slice(10), ...easy.slice(8)];
}
