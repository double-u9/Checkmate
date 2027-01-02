/** Reviews a whole game: evaluates every position, rates every move, adds up accuracy. */
import { Chess } from 'chess.js';
import type { Analysis, GameMove, GameReview, PlayerSummary, Rating, ReviewedMove, Side } from './types.ts';
import { RATINGS } from './types.ts';
import { judge, legalMoves, LIMITS, mateAfter, weigh, type MoveContext, type Probe } from './classify.ts';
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
  /** Never goes back, and reaches the total only when nothing is left to work out. */
  onProgress?: (done: number, total: number) => void;
  /** How the game ended, as in PGN. A repetition or fifty quiet moves at the very end are a draw unless someone won. */
  result?: string;
  /** Moves played before the ones under review, so that a repetition is counted from the start of the game. */
  earlier?: GameMove[];
  /** Chess960: how many ways to castle a position has, which the count of ordinary moves leaves out. */
  castling?: (fen: string) => number;
}

/** Grows whenever a rule or the way of measuring changes, so that reviews saved before can be worked out again. */
export const RULES = 2;

export function toMoves(game: Chess): GameMove[] {
  return game.history({ verbose: true }).map((m, i) => ({
    ply: i + 1, side: m.color as Side, san: m.san, uci: m.lan, from: m.from, to: m.to,
    before: m.before, after: m.after, captured: m.captured, piece: m.piece, promotion: m.promotion,
  }));
}

/** Position without clocks, so that transpositions and repetitions compare equal. */
export const positionKey = (fen: string) => fen.split(' ').slice(0, 4).join(' ');

/** Plies after which the game is drawn. Stalemate, a dead position, a fifth repetition and seventy-five quiet moves end
 *  a game by themselves (FIDE 5.2, 9.6). A third repetition and fifty quiet moves only allow a claim (9.2, 9.3), so they
 *  count where the game stopped, and not where it went on. A mate comes before any of them. */
function drawnPlies(moves: GameMove[], earlier: GameMove[], result?: string): Set<number> {
  const seen = new Map<string, number>();
  const out = new Set<number>();
  const all = [...earlier, ...moves], last = all.length - 1, won = result === '1-0' || result === '0-1';
  if (all[0]) seen.set(positionKey(all[0].before), 1);
  for (const [i, m] of all.entries()) {
    const k = positionKey(m.after);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (i < earlier.length || m.san.endsWith('#')) continue;
    const g = new Chess(m.after), quiet = Number(m.after.split(' ')[4]);
    const claimed = i === last && !won && (n >= 3 || quiet >= 100);
    if (n >= 5 || quiet >= 150 || claimed || g.isStalemate() || g.isInsufficientMaterial()) out.add(m.ply);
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
  const drawn = drawnPlies(moves, opts.earlier ?? [], opts.result);
  // The second look at the end takes about a tenth of the time, and nobody knows its length before it starts.
  const total = fens.length + Math.ceil(fens.length / 9);
  let next = 0, done = 0;

  const worker = async () => {
    while (next < fens.length) {
      const i = next++;
      opts.signal?.throwIfAborted();
      const over = new Chess(fens[i]).moves().length + (opts.castling?.(fens[i]) ?? 0) === 0;
      analyses[i] = over ? { fen: fens[i], lines: [] } : await engine.analyse(fens[i], { nodes, multipv: 3 }, opts.signal);
      opts.onProgress?.(++done, total);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, engine.size) }, worker));

  let inBook = !!opts.book;
  const theory = moves.map((move, i) => {
    const found = inBook ? opts.book?.(move.after) : undefined;
    // Theory may pass through an unnamed position; it ends when nothing named follows.
    inBook &&= !!found || moves.slice(i + 1, i + 3).some((m) => opts.book?.(m.after));
    return { found, isBook: inBook };
  });
  const context = (i: number, previous?: MoveContext['previous']): MoveContext =>
    ({ move: moves[i], before: analyses[i], after: analyses[i + 1], previous, isBook: theory[i].isBook, castling: opts.castling?.(moves[i].before), drawn: drawn.has(moves[i].ply) });

  const second = (part: number) => opts.onProgress?.(fens.length + (total - fens.length) * part, total);
  await settle(moves.map((_, i) => context(i, i ? { move: moves[i - 1], loss: 0 } : undefined)), analyses, engine, nodes, opts.signal, (part) => second(part * 0.9));

  const reviewed: ReviewedMove[] = [];
  let opening: { eco: string; name: string } | undefined;
  let previous: MoveContext['previous'];

  for (const [i, move] of moves.entries()) {
    second(0.9 + (0.1 * i) / moves.length);
    opening = theory[i].found ?? opening;
    const ctx = context(i, previous);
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

  opts.onProgress?.(total, total);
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

/** How the second look is spent. Kept in one place, so that it can be measured and tuned. */
export const LOOK = { factor: 4, near: 1.5, rivals: 2, special: true };

const step = (loss: number) => [LIMITS.same, LIMITS.excellent, LIMITS.good, LIMITS.inaccuracy, LIMITS.mistake].filter((x) => loss > x).length;

/** Whether the first look leaves the rating of a move open. */
export function unsure(ctx: MoveContext): boolean {
  const { move, before, after } = ctx;
  if (!before.lines.length || ctx.isBook && weigh(ctx).best - weigh(ctx).played < LIMITS.inaccuracy || legalMoves(ctx) === 1) return false;
  const w = weigh(ctx), loss = w.best - w.played, mate = mateAfter(ctx, w.listed);
  if (move.san.endsWith('#')) return false;
  // The next position tells another story than the list did.
  if (w.listed && after.lines.length && !ctx.drawn && step(loss) !== step(Math.max(w.other, w.next) - w.next)) return true;
  // Too close to a limit for a short search to tell on which side it lies.
  if (!w.isTop && mate === undefined && step(loss - LOOK.near) !== step(loss + LOOK.near)) return true;
  return LOOK.special && ['brilliant', 'great', 'forced', 'tricky'].includes(judge(ctx).rating);
}

/** A short search can overlook what the next position makes plain, and two searches never agree to the last point.
 *  Where that could change a rating, the leading moves and the one that was played are searched again, longer and side by side. */
async function settle(contexts: MoveContext[], analyses: Analysis[], engine: Analyser, nodes: number, signal?: AbortSignal, look?: (ply: number) => void) {
  const open = contexts.map((c, i) => (unsure(c) ? i : -1)).filter((i) => i >= 0).reverse();
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: Math.max(1, engine.size) }, async () => {
    while (next < open.length) {
      const i = open[next++], { move, before } = contexts[i];
      const rivals = before.lines.map((l) => l.pv[0]).filter((m) => m !== move.uci).slice(0, LOOK.rivals);
      const moves = [...rivals, move.uci];
      analyses[i] = await engine.analyse(before.fen, { nodes: nodes * LOOK.factor, multipv: moves.length, searchmoves: moves }, signal);
      look?.(++done / open.length);
    }
  }));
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
