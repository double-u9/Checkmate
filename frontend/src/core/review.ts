/** Reviews a whole game: evaluates every position, rates every move, adds up accuracy. */
import { Chess } from 'chess.js';
import type { Analysis, GameMove, GameReview, PlayerSummary, Rating, ReviewedMove, Side } from './types.ts';
import { RATINGS } from './types.ts';
import { judge, LIMITS, type MoveContext, type Probe } from './classify.ts';
import { explain, sanLine } from './explain.ts';
import { gameAccuracy, moveAccuracy, volatilityAt, winOf } from './winprob.ts';
import type { SearchOptions } from './uci.ts';

export interface Analyser {
  /** How many positions may be analysed at once. */
  size: number;
  analyse(fen: string, opts: SearchOptions, signal?: AbortSignal): Promise<Analysis>;
}

export interface ReviewOptions {
  nodes?: number;
  signal?: AbortSignal;
  /** Position key to opening, see openings.ts. */
  book?: (fen: string) => { eco: string; name: string } | undefined;
  onProgress?: (done: number, total: number) => void;
}

export function toMoves(game: Chess): GameMove[] {
  return game.history({ verbose: true }).map((m, i) => ({
    ply: i + 1, side: m.color as Side, san: m.san, uci: m.lan, from: m.from, to: m.to,
    before: m.before, after: m.after, captured: m.captured, piece: m.piece, promotion: m.promotion,
  }));
}

/** Position without clocks, so that transpositions and repetitions compare equal. */
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Plies after which the game is drawn by rule (repetition, fifty moves, dead position). */
function drawnPlies(moves: GameMove[]): Set<number> {
  const seen = new Map<string, number>();
  const out = new Set<number>();
  if (moves[0]) seen.set(positionKey(moves[0].before), 1);
  for (const m of moves) {
    const k = positionKey(m.after);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    const g = new Chess(m.after);
    if (n >= 3 || Number(m.after.split(' ')[4]) >= 100 || g.isStalemate() || g.isInsufficientMaterial()) out.add(m.ply);
  }
  return out;
}

const whiteView = (side: Side, a?: { cp?: number; mate?: number }) => {
  if (!a) return {};
  const s = side === 'w' ? 1 : -1;
  return a.mate !== undefined ? { mate: a.mate * s } : { cp: (a.cp ?? 0) * s };
};

export async function reviewGame(moves: GameMove[], engine: Analyser, opts: ReviewOptions = {}): Promise<GameReview> {
  if (!moves.length) throw new Error('There are no moves to review.');
  const nodes = opts.nodes ?? 200_000;
  const fens = [moves[0].before, ...moves.map((m) => m.after)];
  const analyses: Analysis[] = new Array(fens.length);
  const drawn = drawnPlies(moves);
  let next = 0, done = 0;

  const worker = async () => {
    while (next < fens.length) {
      const i = next++;
      opts.signal?.throwIfAborted();
      const over = new Chess(fens[i]).moves().length === 0;
      analyses[i] = over ? { fen: fens[i], lines: [] } : await engine.analyse(fens[i], { nodes, multipv: 3 }, opts.signal);
      opts.onProgress?.(++done, fens.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, engine.size) }, worker));

  await settle(moves, analyses, engine, nodes, opts.signal);

  const reviewed: ReviewedMove[] = [];
  let opening: { eco: string; name: string } | undefined;
  let inBook = !!opts.book;
  let previous: MoveContext['previous'];

  for (const [i, move] of moves.entries()) {
    const found = inBook ? opts.book?.(move.after) : undefined;
    if (found) opening = found;
    // Theory may pass through an unnamed position; it ends when nothing named follows.
    const isBook = inBook && (!!found || moves.slice(i + 1, i + 3).some((m) => opts.book?.(m.after)));
    if (!isBook) inBook = false;

    const ctx: MoveContext = { move, before: analyses[i], after: analyses[i + 1], previous, isBook, drawn: drawn.has(move.ply) };
    let judged = judge(ctx);
    const reply = judged.wantsProbe ?? (judged.rating === 'brilliant' ? judged.offer!.accept : undefined);
    if (reply) {
      ctx.probe = await probeReply(move, reply, engine, nodes, opts.signal);
      judged = judge(ctx);
    }
    const best = analyses[i].lines[0];
    const bestMoves = best ? sanLine(move.before, best.pv) : [];
    reviewed.push({
      ...move,
      rating: judged.rating,
      winBefore: judged.winBefore,
      winAfter: judged.winAfter,
      loss: judged.loss,
      accuracy: moveAccuracy(judged.loss),
      evalAfter: evalAfter(move, analyses[i + 1], drawn.has(move.ply)),
      best: bestMoves[0] && { uci: best.pv[0], san: bestMoves[0].san, line: bestMoves.map((m) => m.san) },
      reply: analyses[i + 1].lines[0] ? sanLine(move.after, analyses[i + 1].lines[0].pv).map((m) => m.san) : undefined,
      opening: judged.rating === 'book' ? opening : undefined,
      explanation: explain({
        move, judged, best, second: analyses[i].lines[1], reply: analyses[i + 1].lines[0],
        probe: ctx.probe, opening, drawn: ctx.drawn, previous: previous?.move,
      }),
    });
    previous = { move, loss: judged.loss };
  }

  return {
    moves: reviewed,
    white: summarise(reviewed, 'w'),
    black: summarise(reviewed, 'b'),
    opening,
    keyMoments: keyMoments(reviewed),
    startEval: whiteView(moves[0].side, analyses[0].lines[0]),
  };
}

function evalAfter(move: GameMove, after: Analysis, drawn: boolean) {
  if (move.san.endsWith('#')) return { mate: 0 };
  if (drawn) return { cp: 0 };
  return whiteView(move.side === 'w' ? 'b' : 'w', after.lines[0]);
}

/** A short search can overlook what the next position makes plain, such as a mate behind a sacrifice.
 *  Where two neighbours disagree about the move between them, the earlier one gets a longer look. */
async function settle(moves: GameMove[], analyses: Analysis[], engine: Analyser, nodes: number, signal?: AbortSignal) {
  let left = 10;
  for (let i = moves.length - 1; i >= 0 && left > 0; i--) {
    const { lines } = analyses[i], next = analyses[i + 1].lines[0];
    if (!lines.length || !next) continue;
    const real = 100 - winOf(next), listed = lines.find((l) => l.pv[0] === moves[i].uci);
    if (listed ? Math.abs(winOf(listed) - real) < LIMITS.inaccuracy : real - winOf(lines[0]) < LIMITS.inaccuracy) continue;
    left--;
    analyses[i] = await engine.analyse(analyses[i].fen, { nodes: nodes * 4, multipv: 3 }, signal);
  }
}

async function probeReply(move: GameMove, reply: string, engine: Analyser, nodes: number, signal?: AbortSignal): Promise<Probe | undefined> {
  const g = new Chess(move.after);
  try { g.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] }); } catch { return undefined; }
  if (!g.moves().length) return undefined;
  const { lines } = await engine.analyse(g.fen(), { nodes, multipv: 1 }, signal);
  return lines[0] && { reply, win: winOf(lines[0]), line: lines[0] };
}

export function summarise(moves: ReviewedMove[], side: Side): PlayerSummary {
  const counts = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>;
  const wins = moves.map((m) => (m.side === 'w' ? m.winAfter : 100 - m.winAfter));
  const size = Math.max(2, Math.min(8, Math.floor(moves.length / 10)));
  const acc: number[] = [], vol: number[] = [];
  moves.forEach((m, i) => {
    if (m.side !== side) return;
    counts[m.rating]++;
    acc.push(m.accuracy);
    vol.push(volatilityAt(wins, i, size));
  });
  return { accuracy: gameAccuracy(acc, vol), counts };
}

export function keyMoments(moves: ReviewedMove[]): number[] {
  const score = (m: ReviewedMove) =>
    m.rating === 'brilliant' ? 100 : m.rating === 'great' ? 45 : m.rating === 'tricky' ? 40
      : ['blunder', 'miss', 'mistake'].includes(m.rating) ? 30 + m.loss : 0;
  return moves.filter((m) => score(m) > 0).sort((a, b) => score(b) - score(a)).slice(0, 8).map((m) => m.ply).sort((a, b) => a - b);
}
