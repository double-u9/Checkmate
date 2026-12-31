/** A game told in five shots: who, how it began, its brightest move, the moment it turned, and how it ended. */
import type { GameReview, Rating } from './types.ts';

export type Shot =
  | { kind: 'cover'; ms: number }
  | { kind: 'end'; ms: number }
  | { kind: 'opening' | 'bright' | 'turn'; from: number; to: number; ms: number };

const SHINE: Partial<Record<Rating, number>> = { brilliant: 60, great: 40, tricky: 12, best: 10, excellent: 4 };

export function recap(review: GameReview): Shot[] {
  const m = review.moves, n = m.length;
  let book = 0;
  while (book < n && m[book].rating === 'book') book++;
  // Without a known opening the first four moves of each side stand in for it.
  const start = Math.min(n, book >= 2 ? Math.min(book, 14) : 8);
  const swing = (i: number) => m[i].winBefore - m[i].winAfter;
  const pick = (score: (i: number) => number, not: number) => {
    let at = -1;
    for (let i = 0; i < n; i++) if (i !== not && score(i) > 0 && (at < 0 || score(i) > score(at))) at = i;
    return at;
  };
  // Checkmate already ends the story, so another bright move is worth more than the last one.
  const bright = pick((i) => (SHINE[m[i].rating] ?? 0) + (m[i].san.includes('x') || m[i].san.includes('+') ? 3 : 0) - (m[i].san.endsWith('#') ? 9 : 0) + i / (n * 2), -1);
  const turn = pick(swing, bright);
  const shot = (kind: 'bright' | 'turn', i: number): Shot => ({ kind, from: Math.max(0, i - 2), to: i + 1, ms: 5200 });
  const middle = [bright >= 0 && shot('bright', bright), turn >= 0 && swing(turn) >= 5 && shot('turn', turn)].filter((s): s is Shot & { to: number } => !!s).sort((a, b) => a.to - b.to);
  return [{ kind: 'cover', ms: 2800 }, { kind: 'opening', from: 0, to: start, ms: Math.max(2600, 900 + start * 230) }, ...middle, { kind: 'end', ms: 4200 }];
}

/** Which position a shot shows after so many milliseconds, and how far the piece on its way has come (0 to 1). */
export function frame(s: Extract<Shot, { to: number }>, ms: number): { ply: number; slide: number } {
  const steps = s.to - s.from, lead = 500, each = s.kind === 'opening' ? 230 : 640, glide = s.kind === 'opening' ? 150 : 320;
  const k = Math.floor((ms - lead) / each);
  if (ms < lead) return { ply: s.from, slide: 1 };
  if (k >= steps) return { ply: s.to, slide: 1 };
  return { ply: s.from + k + 1, slide: Math.min(1, (ms - lead - k * each) / glide) };
}
/** When the last move of a shot has landed. */
export const landed = (s: Extract<Shot, { to: number }>) => 500 + (s.to - s.from - 1) * (s.kind === 'opening' ? 230 : 640) + (s.kind === 'opening' ? 150 : 320);
