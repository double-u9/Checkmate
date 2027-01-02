/**
 * Gives a move one of the twelve ratings.
 *
 * The expected-points limits (0.02 / 0.05 / 0.10 / 0.20) and the ideas behind
 * Brilliant, Great, Miss and Tricky follow the definitions chess.com publishes.
 * "Forced" has no published definition, so its rule is our own. All concrete
 * thresholds below are ours too, and are covered by tests/ratings.test.ts.
 */
import { Chess } from 'chess.js';
import type { Analysis, EngineLine, GameMove, Rating } from './types.ts';
import { winOf } from './winprob.ts';
import {
  bestCapture, biggestOffer, capture, exchange, forkTargets, idx, inCheck, other, parseBoard, VALUE, type Offer,
} from './board.ts';

export const LIMITS = {
  /** Less than half a point is no difference: the move is as good as the best one. */
  same: 0.5,
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
  /** Gap to the second-best move that makes a move "the only good one". */
  onlyMove: 10,
  winning: 70,
  /** A mate this short is always found, so missing it or allowing it never counts as a good move. */
  shortMate: 3,
  /** Above this the game is already decided and nothing is brilliant any more. */
  decided: 96,
  /** Material left en prise that counts as a piece sacrifice. */
  sacrifice: 2,
};

export interface Probe {
  /** Opponent's tempting reply (UCI) and the evaluation after it, from the mover's side. */
  reply: string;
  win: number;
  line: EngineLine;
}

export interface MoveContext {
  move: GameMove;
  before: Analysis;
  /** Analysis of the position after the move; no lines when the game is over there. */
  after: Analysis;
  previous?: { move: GameMove; loss: number };
  isBook?: boolean;
  /** Set when the position after the move is a draw by rule. */
  drawn?: boolean;
  /** Chess960: ways to castle here, which chess.js does not count. */
  castling?: number;
  probe?: Probe;
}

export interface Judged {
  rating: Rating;
  winBefore: number;
  winAfter: number;
  loss: number;
  offer: Offer | null;
  /** A second look is needed at this reply before the rating is final. */
  wantsProbe?: string;
}

export function winAfterMove(ctx: MoveContext): number {
  const game = new Chess(ctx.move.after);
  if (game.isCheckmate()) return 100;
  if (ctx.drawn || game.isStalemate() || game.isInsufficientMaterial()) return 50;
  return 100 - winOf(ctx.after.lines[0]);
}

/** The offer a move makes, if it is a real and voluntary piece sacrifice. */
export function findSacrifice(move: GameMove, previous?: GameMove): Offer | null {
  const board = parseBoard(move.after);
  const credit = (move.captured ? VALUE[move.captured] : 0) + (move.promotion ? VALUE[move.promotion] - 1 : 0);
  const offer = biggestOffer(board, move.side, credit);
  // Leaving a recapture for later and offering another piece first: the piece still to be
  // taken back was already owed, so it does not pay for the new one.
  if (offer && offer.square === move.to && previous?.captured && previous.to !== move.to) {
    const owed = exchange(parseBoard(move.before), idx(previous.to), move.side);
    const taken = capture(board, idx(offer.accept.slice(0, 2)), idx(offer.square));
    offer.cost += Math.min(owed, exchange(taken, idx(previous.to), move.side));
  }
  if (!offer || (offer.cost < LIMITS.sacrifice && !pieceForPawns(board, move, offer))) return null;

  // A piece that was lost anyway is not a sacrifice: some other move must have kept it.
  const game = new Chess(move.before);
  const saved = game.moves({ verbose: true }).some((m) => {
    if (m.lan === move.uci) return false;
    const alt = biggestOffer(parseBoard(m.after), move.side, m.captured ? VALUE[m.captured] : 0);
    return !alt || alt.cost < LIMITS.sacrifice;
  });
  return saved ? offer : null;
}

/** A knight or more for at most two pawns is a sacrifice too, even if it costs one point. */
function pieceForPawns(board: string[], move: GameMove, offer: Offer): boolean {
  if (offer.cost < 1 || VALUE[offer.piece] < 3 || (move.captured && move.captured !== 'p')) return false;
  const taken = capture(board, idx(offer.accept.slice(0, 2)), idx(offer.square));
  const back = bestCapture(taken, move.side);
  return back.gain <= 1;
}

/** Mate in one, if `side` could move again. */
export function threatensMate(fen: string, side: 'w' | 'b'): string | null {
  const parts = fen.split(' ');
  if (inCheck(parseBoard(fen), other(side))) return null;
  parts[1] = side; parts[3] = '-';
  try {
    const game = new Chess(parts.join(' '));
    return game.moves({ verbose: true }).find((m) => m.san.endsWith('#'))?.san ?? null;
  } catch { return null; }
}

/** Plies of a forced mate as the mover sees them: more is better. Nothing when no mate is in sight. */
const mateRank = (mate?: number) => (mate === undefined ? undefined : mate > 0 ? 1000 - mate : -1000 - mate);

/** The mate the move leads to, from the mover's side: 2 is mate in two, -1 is mated by the next move. */
export function mateAfter(ctx: MoveContext, listed?: EngineLine): number | undefined {
  if (ctx.move.san.endsWith('#')) return 1;
  if (ctx.drawn || !ctx.after.lines.length) return undefined;
  const next = ctx.after.lines[0]?.mate;
  // The next position has looked one move further, so a mate it sees is real.
  if (next !== undefined) return next > 0 ? -next : 1 - next;
  return listed?.mate;
}

/** What the best move and the played move are worth, measured so that the two can be compared. */
export function weigh(ctx: MoveContext) {
  const { move, before } = ctx, first = before.lines[0];
  const listed = before.lines.find((l) => l.pv[0] === move.uci), rest = before.lines.find((l) => l !== listed);
  const next = winAfterMove(ctx), over = move.san.endsWith('#') || !ctx.after.lines.length || !!ctx.drawn;
  // A move that stands in the list was searched as deep as the best one, so their scores compare directly.
  // The end of the game, or a mate that the next position finds, is certain and comes first.
  const played = !listed || over || ctx.after.lines[0]?.mate !== undefined ? next : winOf(listed);
  /** The best there was apart from this move. */
  const other = rest ? winOf(rest) : played;
  return { first, listed, played, other, next, best: Math.max(played, other), isTop: !!first && listed === first && played >= other };
}

export const legalMoves = (ctx: MoveContext) => new Chess(ctx.move.before).moves().length + (ctx.castling ?? 0);

export function judge(ctx: MoveContext): Judged {
  const { move, previous } = ctx;
  const { first, listed, isTop, best: bestWin, played: after, other: otherWin } = weigh(ctx);
  const loss = bestWin - after;
  const mate = mateAfter(ctx, listed), bestMate = first?.mate;
  /** A longer way to mate, or a shorter way to lose, is not the best move although the win chance is the same. */
  const slower = !isTop && bestMate !== undefined && !move.san.endsWith('#')
    && (bestMate > 0 ? (mateRank(mate) ?? 0) < mateRank(bestMate)! : mate !== undefined && mateRank(mate)! < mateRank(bestMate)!);
  /** A short mate that was there and is gone, or one that this move lets in. */
  const missed = bestMate !== undefined && bestMate > 0 && bestMate <= LIMITS.shortMate && !(mate !== undefined && mate > 0);
  const allowed = mate !== undefined && mate < 0 && mate >= -LIMITS.shortMate && !(bestMate !== undefined && bestMate < 0);

  const done = (rating: Rating, extra: Partial<Judged> = {}): Judged =>
    ({ rating, winBefore: bestWin, winAfter: after, loss, offer: null, ...extra });

  // Mate is mate, however well known the trap is.
  if (ctx.isBook && !move.san.endsWith('#') && loss < LIMITS.mistake) return done('book');

  const boardBefore = parseBoard(move.before);
  const legal = legalMoves(ctx);
  if (legal === 1) return done('forced');

  const isBest = isTop || (loss < LIMITS.same && !slower && !allowed);
  const recapture = !!move.captured && previous?.move.captured !== undefined && previous.move.to === move.to;
  const checked = inCheck(boardBefore, move.side);

  // Brilliant: a sound piece sacrifice, in a game that was not already decided.
  if (loss <= LIMITS.excellent && after >= 45 && otherWin < LIMITS.decided) {
    const offer = findSacrifice(move, ctx.previous?.move);
    if (offer) return done('brilliant', { offer });
  }

  if (isBest) {
    const gap = Math.max(0, after - otherWin);
    // Forced: nothing else was sensible, and it was plain to see.
    if (gap >= LIMITS.mistake && (recapture || (checked && legal <= 3))) return done('forced');

    const target = idx(move.to);
    const freePiece = !!move.captured && move.captured !== 'p' && exchange(boardBefore, target, move.side) >= 2;
    const justSaved = !move.captured && !move.san.includes('+')
      && exchange(boardBefore, idx(move.from), other(move.side)) >= 2;
    const turnsGame = (otherWin < 45 && after >= 45) || (otherWin < LIMITS.winning && after >= LIMITS.winning);
    if (gap >= LIMITS.onlyMove && (turnsGame || gap >= LIMITS.mistake) && otherWin < 85 && after >= 30 && !move.san.endsWith('#')
      && !recapture && !freePiece && !justSaved) return done('great');
    return done('best');
  }

  // Miss: the opponent slipped, the win was there, and it is gone.
  if (previous && previous.loss >= LIMITS.inaccuracy && bestWin >= LIMITS.winning
    && loss >= LIMITS.inaccuracy && after < LIMITS.winning && after >= 30) return done('miss');

  // Win chances hardly move when the game is all but decided, yet a short mate missed or walked into is a slip.
  if (loss <= LIMITS.inaccuracy && (missed || allowed)) return done('inaccuracy');

  if (loss > LIMITS.excellent && loss <= LIMITS.inaccuracy && after >= 30 && !recapture) {
    const trap = findTrap(ctx, after);
    if (trap === 'confirmed') return done('tricky', { offer: findSacrifice(move, ctx.previous?.move) });
    if (trap) return done(loss <= LIMITS.good ? 'good' : 'inaccuracy', { wantsProbe: trap });
  }

  if (loss <= LIMITS.excellent) return done('excellent');
  if (loss <= LIMITS.good) return done('good');
  if (loss <= LIMITS.inaccuracy) return done('inaccuracy');
  if (loss <= LIMITS.mistake) return done('mistake');
  return done('blunder');
}

/** Tricky: a second-rate move that sets a problem. It has to give something up or make a
 *  threat, and the natural answer has to be wrong. Returns the reply worth checking. */
function findTrap(ctx: MoveContext, after: number): 'confirmed' | string | null {
  const { move, probe } = ctx;
  const board = parseBoard(move.after);
  const offer = findSacrifice(move, ctx.previous?.move) ?? pawnBait(move);
  const rank = (sq: string) => (move.side === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  const retreat = rank(move.to) < rank(move.from) && !move.captured;
  if (offer) {
    if (!probe) return offer.accept;
    if (probe.win - after >= LIMITS.onlyMove && probe.win >= 50) return 'confirmed';
  }
  if (retreat) return null;
  const threat = forkTargets(board, idx(move.to)).length >= 2 || !!threatensMate(move.after, move.side);
  const [reply, next] = ctx.after.lines;
  if (threat && reply && next && winOf(reply) - winOf(next) >= LIMITS.onlyMove) return 'confirmed';
  return null;
}

/** A pawn or unprotected piece left for the taking also counts as bait, when this move is what put it there.
 *  Taking back after a trade is no bait, and neither is something that stood there for the taking before. */
function pawnBait(move: GameMove): Offer | null {
  const board = parseBoard(move.after), was = parseBoard(move.before);
  const them = other(move.side);
  let best: Offer | null = null;
  const game = new Chess(move.after);
  for (const m of game.moves({ verbose: true })) {
    if (!m.captured) continue;
    const gain = exchange(board, idx(m.to), them)
      - (m.to === move.to ? (move.captured ? VALUE[move.captured] : 0) : exchange(was, idx(m.to), them));
    if (gain >= 1 && (!best || gain > best.cost)) {
      best = { square: m.to, piece: m.captured, accept: m.lan, cost: gain };
    }
  }
  return best;
}
