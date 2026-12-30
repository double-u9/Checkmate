/** What a player's own games say about them. Counts only: no scores are invented, and
 *  anything resting on a handful of games says so. */
import { Chess } from 'chess.js';

export interface ScoutGame { pgn: string; white: string; black: string; result: string; opening?: string }
export interface Tally { name: string; games: number; wins: number; draws: number; losses: number }
export interface Scouting {
  player: string;
  games: number;
  asWhite: Tally; asBlack: Tally;
  firstMoves: Tally[];
  answers: { to: string; replies: Tally[] }[];
  openings: Tally[];
  castles: { short: number; long: number; never: number };
  averageMoves: number;
  shortLosses: number;
  notes: string[];
}

/** The name that appears in most games, which is whose file it is. */
export function likelyPlayer(games: ScoutGame[]): string | undefined {
  const n = new Map<string, number>();
  for (const g of games) for (const p of [g.white, g.black]) n.set(p, (n.get(p) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
const blank = (name: string): Tally => ({ name, games: 0, wins: 0, draws: 0, losses: 0 });
export const score = (t: Tally) => (t.games ? ((t.wins + t.draws / 2) / t.games) * 100 : 0);
/** Below this many games a percentage says more about luck than about the player. */
export const ENOUGH = 8;

export function scout(all: ScoutGame[], player: string): Scouting {
  const me = player.trim().toLowerCase();
  const games = all.filter((g) => g.white.toLowerCase() === me || g.black.toLowerCase() === me);
  const s: Scouting = {
    player, games: games.length, asWhite: blank('White'), asBlack: blank('Black'), firstMoves: [], answers: [], openings: [],
    castles: { short: 0, long: 0, never: 0 }, averageMoves: 0, shortLosses: 0, notes: [],
  };
  const first = new Map<string, Tally>(), open = new Map<string, Tally>(), reply = new Map<string, Map<string, Tally>>();
  const hit = (m: Map<string, Tally>, key: string, add: (t: Tally) => void) => { if (!m.has(key)) m.set(key, blank(key)); add(m.get(key)!); };
  let plies = 0;
  for (const g of games) {
    const white = g.white.toLowerCase() === me;
    const c = new Chess(); c.loadPgn(g.pgn);
    const h = c.history();
    plies += h.length;
    const won = g.result === (white ? '1-0' : '0-1'), lost = g.result === (white ? '0-1' : '1-0'), drew = g.result === '1/2-1/2';
    const add = (t: Tally) => { t.games++; if (won) t.wins++; if (lost) t.losses++; if (drew) t.draws++; };
    add(white ? s.asWhite : s.asBlack);
    if (white && h[0]) hit(first, h[0], add);
    if (!white && h[1]) { if (!reply.has(h[0])) reply.set(h[0], new Map()); hit(reply.get(h[0])!, h[1], add); }
    if (g.opening) hit(open, g.opening, add);
    const castle = h.find((m, i) => i % 2 === (white ? 0 : 1) && m.startsWith('O-O'));
    s.castles[!castle ? 'never' : castle.startsWith('O-O-O') ? 'long' : 'short']++;
    if (lost && h.length < 50) s.shortLosses++;
  }
  const top = (m: Map<string, Tally>) => [...m.values()].sort((a, b) => b.games - a.games);
  s.firstMoves = top(first);
  s.answers = [...reply].map(([to, m]) => ({ to, replies: top(m) })).sort((a, b) => b.replies.reduce((n, r) => n + r.games, 0) - a.replies.reduce((n, r) => n + r.games, 0));
  s.openings = top(open).slice(0, 8);
  s.averageMoves = games.length ? Math.round(plies / 2 / games.length) : 0;

  const { asWhite: w, asBlack: b } = s;
  if (w.games >= ENOUGH && b.games >= ENOUGH && Math.abs(score(w) - score(b)) >= 15) {
    s.notes.push(`Scores ${Math.round(score(w))}% as White and ${Math.round(score(b))}% as Black. ${score(w) > score(b) ? 'Taking White against them matters' : 'They are more dangerous with Black'}.`);
  }
  const f = s.firstMoves[0];
  if (f && w.games >= ENOUGH) s.notes.push(`Opens with 1. ${f.name} in ${f.games} of ${w.games} games as White.`);
  for (const a of s.answers.slice(0, 2)) {
    const total = a.replies.reduce((n, r) => n + r.games, 0);
    if (total >= 5) s.notes.push(`Answers 1. ${a.to} with ${a.replies[0].name} in ${a.replies[0].games} of ${total} games.`);
  }
  const weak = s.openings.filter((o) => o.games >= 5 && score(o) <= 35).sort((x, y) => score(x) - score(y))[0];
  if (weak) s.notes.push(`Struggles in the ${weak.name}: ${weak.wins} wins in ${weak.games} games.`);
  const losses = w.losses + b.losses;
  if (losses >= 5 && s.shortLosses / losses >= 0.4) s.notes.push(`${s.shortLosses} of ${losses} losses came before move 25, so early pressure works.`);
  if (games.length >= ENOUGH && s.castles.never / games.length >= 0.35) s.notes.push(`Never castled in ${s.castles.never} of ${games.length} games, so the king is often in the centre.`);
  return s;
}
