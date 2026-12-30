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
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
  /** Gap to the second-best move that makes a move "the only good one". */
  onlyMove: 10,
  winning: 70,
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

function sameMove(a?: string, b?: string) { return !!a && !!b && a === b; }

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

export function judge(ctx: MoveContext): Judged {
  const { move, before, previous } = ctx;
  const [first, second] = before.lines;
  const bestWin = winOf(first);
  const secondWin = second ? winOf(second) : bestWin;
  const isTop = sameMove(first?.pv[0], move.uci);

  let after = winAfterMove(ctx);
  let loss = isTop ? 0 : Math.max(0, bestWin - after);
  const listed = before.lines.find((l) => sameMove(l.pv[0], move.uci));
  if (listed && !isTop) loss = Math.min(loss, Math.max(0, bestWin - winOf(listed)));
  // A move that is mate is never worse than the engine's first line.
  if (after === 100) loss = 0;
  if (isTop && after < bestWin - 1 && !ctx.drawn) after = bestWin;

  const done = (rating: Rating, extra: Partial<Judged> = {}): Judged =>
    ({ rating, winBefore: bestWin, winAfter: after, loss, offer: null, ...extra });

  // Mate is mate, however well known the trap is.
  if (ctx.isBook && !move.san.endsWith('#') && loss < LIMITS.mistake) return done('book');

  const boardBefore = parseBoard(move.before);
  const legal = new Chess(move.before).moves().length;
  if (legal === 1) return done('forced');

  const isBest = isTop || loss < 0.05;
  const alternative = isTop ? secondWin : bestWin;
  const recapture = !!move.captured && previous?.move.captured !== undefined && previous.move.to === move.to;
  const checked = inCheck(boardBefore, move.side);

  // Brilliant: a sound piece sacrifice, in a game that was not already decided.
  if (loss <= LIMITS.excellent && after >= 45 && alternative < LIMITS.decided) {
    const offer = findSacrifice(move, ctx.previous?.move);
    if (offer) return done('brilliant', { offer });
  }

  if (isBest) {
    const gap = isTop ? bestWin - secondWin : 0;
    // Forced: nothing else was sensible, and it was plain to see.
    if (gap >= LIMITS.mistake && (recapture || (checked && legal <= 3))) return done('forced');

    const target = idx(move.to);
    const freePiece = !!move.captured && move.captured !== 'p' && exchange(boardBefore, target, move.side) >= 3;
    const justSaved = !move.captured && !move.san.includes('+')
      && exchange(boardBefore, idx(move.from), other(move.side)) >= 2;
    const turnsGame = (secondWin < 45 && bestWin >= 45) || (secondWin < LIMITS.winning && bestWin >= LIMITS.winning);
    if (gap >= LIMITS.onlyMove && (turnsGame || gap >= LIMITS.mistake) && secondWin < 85 && bestWin >= 30 && !move.san.endsWith('#')
      && !recapture && !freePiece && !justSaved) return done('great');
    return done('best');
  }

  // Miss: the opponent slipped, the win was there, and it is gone.
  if (previous && previous.loss >= LIMITS.inaccuracy && bestWin >= LIMITS.winning
    && loss >= LIMITS.inaccuracy && after < LIMITS.winning && after >= 30) return done('miss');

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

/** A pawn or unprotected piece left for the taking also counts as bait. */
function pawnBait(move: GameMove): Offer | null {
  const board = parseBoard(move.after);
  const them = other(move.side);
  let best: Offer | null = null;
  const game = new Chess(move.after);
  for (const m of game.moves({ verbose: true })) {
    if (!m.captured) continue;
    const gain = exchange(board, idx(m.to), them);
    if (gain >= 1 && (!best || gain > best.cost)) {
      best = { square: m.to, piece: m.captured, accept: m.lan, cost: gain };
    }
  }
  return best;
}
