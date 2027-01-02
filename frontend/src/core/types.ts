/** Shared types for the review core. Nothing in src/core touches the DOM, so the
 *  same code runs in the browser, in a worker and in the Node tests. */

export type Side = 'w' | 'b';

export const RATINGS = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book',
  'forced', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder',
] as const;
export type Rating = (typeof RATINGS)[number];

/** One engine line. Scores are from the side to move. */
export interface EngineLine {
  cp?: number;
  mate?: number;
  pv: string[];
  depth: number;
}

export interface Analysis {
  fen: string;
  lines: EngineLine[];
}

export interface GameMove {
  ply: number;
  side: Side;
  san: string;
  uci: string;
  from: string;
  to: string;
  before: string;
  after: string;
  captured?: string;
  piece: string;
  promotion?: string;
}

export interface ReviewedMove extends GameMove {
  rating: Rating;
  /** Win chance (0-100) of the player who moved, before and after the move. */
  winBefore: number;
  winAfter: number;
  /** Win chance given away, never negative. */
  loss: number;
  accuracy: number;
  /** Evaluation after the move, from White's side. */
  evalAfter: { cp?: number; mate?: number };
  best?: { uci: string; san: string; line: string[] };
  /** What the opponent does next, in SAN, starting with the reply. */
  reply?: string[];
  opening?: { eco: string; name: string };
  explanation: string;
}

export interface PlayerSummary {
  accuracy: number;
  counts: Record<Rating, number>;
}

export interface GameReview {
  moves: ReviewedMove[];
  white: PlayerSummary;
  black: PlayerSummary;
  opening?: { eco: string; name: string };
  /** Plies worth stopping at, in game order. */
  keyMoments: number[];
  startEval: { cp?: number; mate?: number };
  /** What made this review, so that two reviews can be compared fairly. Reviews from before December 2026 have none. */
  made?: { engine: string; nodes: number; at: number; /** The version of the rules, see RULES in review.ts. Missing before January 2027. */ rules?: number };
}
