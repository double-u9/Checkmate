import type { EngineLine } from './types.ts';

/** How much the small net reads an advantage too low. Set against the full-size engine on
 *  twenty real games: the small one shows about a sixth less once a side is clearly ahead,
 *  and the gap closes towards an equal position. */
export const READING = { lift: 0.2, from: 300 };

/** Win chance in percent for a centipawn score, from the same side.
 *  The curve is the one lichess publishes, fitted on real rated games. */
export function winFromCp(cp: number): number {
  const fair = cp * (1 + READING.lift * Math.min(1, Math.abs(cp) / READING.from));
  const c = Math.max(-1500, Math.min(1500, fair));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

export function winOf(line: Pick<EngineLine, 'cp' | 'mate'> | undefined): number {
  if (!line) return 50;
  if (line.mate !== undefined) return line.mate > 0 ? 100 : 0;
  return winFromCp(line.cp ?? 0);
}

/** Accuracy of a single move from the win chance it gave away. */
export function moveAccuracy(loss: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
  return Math.max(0, Math.min(100, raw));
}

function mean(v: number[]) { return v.reduce((a, b) => a + b, 0) / v.length; }

/** Game accuracy: a mean weighted by how sharp the game was at that point, averaged
 *  with the harmonic mean so that single collapses are not washed out. */
export function gameAccuracy(accuracies: number[], volatility: number[]): number {
  if (!accuracies.length) return 0;
  const w = volatility.map((x) => Math.max(0.5, Math.min(12, x)));
  const total = w.reduce((a, b) => a + b, 0);
  const weighted = accuracies.reduce((s, a, i) => s + a * w[i], 0) / total;
  const harmonic = accuracies.length / accuracies.reduce((s, a) => s + 1 / Math.max(a, 1), 0);
  return (weighted + harmonic) / 2;
}

export function volatilityAt(wins: number[], index: number, size: number): number {
  const start = Math.max(0, Math.min(index - Math.floor(size / 2), wins.length - size));
  const w = wins.slice(start, start + size);
  if (w.length < 2) return 1;
  const m = mean(w);
  return Math.sqrt(mean(w.map((x) => (x - m) ** 2)));
}
