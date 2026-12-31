/** Drills: the parts that need no screen. Squares, knight paths, guessing, endings, famous positions, the boss of the week, the placement test. */
import { Chess } from 'chess.js';
import type { Played, Puzzle, Stored } from './puzzles.ts';
import { TOWER, type Foe } from './story.ts';
import type { Side } from './types.ts';
import { winFromCp } from './winprob.ts';

/** public/data/drills.json */
export interface DrillData { brilliant: { fen: string; lead: string; uci: string }[]; only: { fen: string; uci: string }[]; convert: string[]; hold: string[] }

const FILES = 'abcdefgh';
export const squareName = (n: number) => FILES[n % 8] + (1 + Math.floor(n / 8));
/** A square to look for, never the same twice in a row. */
export function nextSquare(last: string, random: () => number): string {
  let s = last;
  while (s === last) s = squareName(Math.floor(random() * 64));
  return s;
}

const JUMPS = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
export const knightMoves = (sq: string): string[] => {
  const f = FILES.indexOf(sq[0]), r = Number(sq[1]);
  return JUMPS.map(([a, b]) => [f + a, r + b]).filter(([x, y]) => x >= 0 && x < 8 && y > 0 && y < 9).map(([x, y]) => FILES[x] + y);
};
/** The fewest jumps from one square to another, with the path. The squares in `shut` cannot be entered. */
export function knightPath(from: string, to: string, shut: string[] = []): string[] | null {
  const came = new Map([[from, '']]), row = [from];
  for (const s of row) {
    if (s === to) { const path = [s]; for (let p = came.get(s)!; p; p = came.get(p)!) path.unshift(p); return path; }
    for (const n of knightMoves(s)) if (!came.has(n) && !shut.includes(n)) { came.set(n, s); row.push(n); }
  }
  return null;
}
export interface KnightTask { from: string; to: string; shut: string[]; least: number }
/** A knight and a square to reach. Later rounds are longer and have guarded squares in the way. */
export function knightTask(round: number, random: () => number): KnightTask {
  const pick = () => squareName(Math.floor(random() * 64));
  for (;;) {
    const from = pick(), to = pick(), shut = Array.from({ length: Math.min(round * 2, 16) }, pick).filter((s) => s !== from && s !== to);
    const path = from !== to && knightPath(from, to, shut), least = path ? path.length - 1 : 0;
    if (least >= Math.min(2 + Math.floor(round / 3), 4)) return { from, to, shut: [...new Set(shut)], least };
  }
}

/** Points for a guess of the evaluation, 0 to 100. A pawn matters more in an even game than in a won one. */
export const guessPoints = (guess: number, real: number) => Math.max(0, Math.round(100 - 2.5 * Math.abs(winFromCp(guess * 100) - winFromCp(real * 100))));

/** Points for a guess of the master's move. A move as good as the master's counts almost as much. */
export const masterPoints = (same: boolean, loss: number) => (same ? 3 : loss <= 2 ? 2 : loss <= 6 ? 1 : 0);

export interface Task { id: string; name: string; tip: string; fen: string; side: Side; /** Hold it for a draw. */ hold?: boolean; /** Moves to last. */ last?: number }
/** The endings everyone needs, from easy to hard. */
export const ENDINGS: Task[] = [
  { id: 'ladder', name: 'Two rooks', tip: 'One rook guards a row, the other checks on the next one. Climb like a ladder.', fen: '8/8/8/4k3/8/8/8/RR4K1 w - - 0 1', side: 'w' },
  { id: 'queen', name: 'Queen against king', tip: 'Shrink the box with the queen a knight’s jump from the king, then bring your own king. Watch out for stalemate.', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', side: 'w' },
  { id: 'rook', name: 'Rook against king', tip: 'The rook cuts the king off, your king walks up to face it, then a check pushes it back one row.', fen: '8/8/8/4k3/8/8/8/3RK3 w - - 0 1', side: 'w' },
  { id: 'bishops', name: 'Two bishops', tip: 'Side by side, the bishops make a wall. Push the king into a corner with your own king close by.', fen: '8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', side: 'w' },
  { id: 'pawn', name: 'King and pawn', tip: 'Your king goes in front of the pawn, not behind it.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', side: 'w' },
  { id: 'opposition', name: 'Hold against a pawn', tip: 'Stay in front of the pawn. When the kings face each other, it should be the other side’s turn.', fen: '8/4k3/8/4K3/4P3/8/8/8 w - - 0 1', side: 'b', hold: true, last: 25 },
  { id: 'square', name: 'Catch the pawn', tip: 'Draw a square from the pawn to its last row. If your king can step into it, you are in time.', fen: '8/5k2/8/8/P7/8/8/6K1 b - - 0 1', side: 'b', hold: true, last: 25 },
  { id: 'queen-pawn', name: 'Queen against a pawn', tip: 'Check until the king has to stand in front of its own pawn. Each time it does, your king gets one step closer.', fen: '8/8/8/8/8/1Q6/3pk3/7K w - - 0 1', side: 'w' },
  { id: 'lucena', name: 'Lucena: build a bridge', tip: 'Drive the king one file away, then put your rook on the fourth row. It will block the checks.', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', side: 'w' },
  { id: 'philidor', name: 'Philidor: the third row', tip: 'Keep the rook on the third row from your side until the pawn steps there. Then go far back and give checks from behind.', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', side: 'b', hold: true, last: 30 },
  { id: 'knight', name: 'Bishop and knight', tip: 'The hardest mate. It only works in a corner of your bishop’s colour. Take your time, you have fifty moves.', fen: '8/8/8/4k3/8/8/8/2B1K1N1 w - - 0 1', side: 'w' },
];

export interface Famous { id: string; name: string; who: string; hook: string; side: Side; /** A classic game and the half move to start from, or a position. */ game?: string; ply?: number; fen?: string; hold?: boolean; last?: number }
export const FAMOUS: Famous[] = [
  { id: 'opera', name: 'The Opera Game', who: 'Paul Morphy, 1858', hook: 'Four moves from the end. Can you find what Morphy found?', side: 'w', game: 'opera', ply: 26 },
  { id: 'immortal', name: 'The Immortal Game', who: 'Adolf Anderssen, 1851', hook: 'Pieces everywhere, and a king in the middle.', side: 'w', game: 'immortal', ply: 34 },
  { id: 'evergreen', name: 'The Evergreen Game', who: 'Adolf Anderssen, 1852', hook: 'Black threatens mate. You have to be faster.', side: 'w', game: 'evergreen', ply: 38 },
  { id: 'lasker', name: 'Lasker’s Double Bishop', who: 'Emanuel Lasker, 1889', hook: 'Both bishops look at the king.', side: 'w', game: 'lasker', ply: 28 },
  { id: 'vienna', name: 'Eleven Moves in Vienna', who: 'Richard Reti, 1910', hook: 'Black has just taken on e4. Punish it.', side: 'w', game: 'reti', ply: 16 },
  { id: 'century', name: 'The Boy from Brooklyn', who: 'Robert James Fischer, 1956', hook: 'Your queen is attacked. Do you move it?', side: 'b', game: 'century', ply: 33 },
  { id: 'reti', name: 'Reti’s study', who: 'Richard Reti, 1921', hook: 'The king looks two moves too late on both sides. It is not. Hold the draw.', side: 'w', fen: '7K/8/k1P5/7p/8/8/8/8 w - - 0 1', hold: true, last: 25 },
  { id: 'saavedra', name: 'The Saavedra position', who: 'Fernando Saavedra, 1895', hook: 'Everyone thought it was a draw, until a monk in Glasgow looked again.', side: 'w', fen: '8/8/1KP5/3r4/8/8/8/k7 w - - 0 1' },
];
export function famousTask(f: Famous, pgn: (id: string) => string): Task {
  let fen = f.fen;
  if (!fen) { const g = new Chess(); g.loadPgn(pgn(f.game!)); fen = g.history({ verbose: true })[f.ply!].before; }
  return { id: f.id, name: f.name, tip: f.hook, fen, side: f.side, hold: f.hold, last: f.last };
}

/** A position to win or to save, played by the side to move or against it. */
export const convertTask = (fen: string, id: string): Task => ({ id, name: 'Win the won game', tip: 'You are clearly better. Trade pieces, keep it simple, and finish it.', fen, side: fen.split(' ')[1] as Side });
export const holdTask = (fen: string, id: string): Task => ({ id, name: 'Save the lost game', tip: 'You are clearly worse. Make every move hard for the other side.', fen, side: fen.split(' ')[1] as Side, hold: true, last: 25 });

/** Won games that slipped away and lost games that could be defended, out of your own. One of each kind per game, the newest first. */
export function fromMine(games: (Played & { result: string })[], me: string[]): { convert: string[]; hold: string[] } {
  const out = { convert: [] as string[], hold: [] as string[] }, names = me.map((n) => n.trim().toLowerCase());
  for (const g of games) for (const side of ['w', 'b'] as const) {
    if (!g.review || !names.includes((side === 'w' ? g.white : g.black).trim().toLowerCase())) continue;
    const won = g.result === (side === 'w' ? '1-0' : '0-1'), at = (lo: number, hi: number) => g.review!.moves.find((m) => m.side === side && m.ply > 12 && m.winBefore >= lo && m.winBefore <= hi)?.before;
    const a = !won && at(84, 97), b = at(12, 27);
    if (a) out.convert.push(a);
    if (b) out.hold.push(b);
  }
  return out;
}

export const brilliants = (d: DrillData): Puzzle[] => d.brilliant.map((b) => {
  const g = new Chess(b.fen); g.move({ from: b.lead.slice(0, 2), to: b.lead.slice(2, 4), promotion: b.lead[4] });
  return { id: `x:${g.fen().split(' ')[0]}`, fen: g.fen(), side: g.turn(), lead: { fen: b.fen, uci: b.lead }, line: [b.uci], goal: 'better' };
});
export const onlies = (d: DrillData): Puzzle[] => d.only.map((b) => ({ id: `o:${b.fen.split(' ')[0]}`, fen: b.fen, side: b.fen.split(' ')[1] as Side, line: [b.uci], goal: 'better' }));

/** Weeks start on Monday, the same for everyone. Day 0 was a Thursday. */
export const weekOf = (day: number) => Math.floor((day + 3) / 7);
/** The boss of the week: someone from the tower at full strength, and a position in which you are better. */
export function bossOf(week: number, positions: string[]): Foe {
  const fen = positions[week % positions.length], who = TOWER[week % TOWER.length], side = fen.split(' ')[1] as Side;
  return { ...who, id: `boss-${week}`, fen, side, last: undefined, skill: 20, ms: 900, slip: 0, style: 'plain', title: 'The boss of the week', rule: 'You are better here, and the boss plays at full strength. Win it.', tale: '' };
}

/* The placement test. It climbs after a right answer and steps down after a wrong one, by less each time. */
/** How hard a puzzle is, on the scale of a rating. */
export const hardness = (s: Pick<Stored, 'level' | 'line'>) => 550 + 330 * (s.level ?? 2) + 160 * ((s.line.length - 1) / 2);
export const TEST = 10, FIRST = 1100;
export function nextRating(now: number, asked: number, right: boolean, n: number): number {
  const expected = 1 / (1 + 10 ** ((asked - now) / 400)), step = 420 * 0.84 ** n;
  return Math.max(400, Math.min(2200, now + step * ((right ? 1 : 0) - expected)));
}
/** The next puzzle: the closest to what you can do, out of those not asked yet. */
export function nextAsked(bank: Puzzle[], used: string[], rating: number, random: () => number): Puzzle {
  const left = bank.filter((p) => p.level && !used.includes(p.id)).map((p) => ({ p, far: Math.abs(hardness({ level: p.level!, line: p.line }) - rating) })).sort((a, b) => a.far - b.far);
  const near = left.filter((x) => x.far <= left[0].far + 60);
  return near[Math.floor(random() * near.length)].p;
}
