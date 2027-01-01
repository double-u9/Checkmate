import { longest, level, mineOf, points, type Deeds, type Mine } from '@/core/me';
import { loadGames } from './games';
import { allDigests } from './mine';
import type { Progress } from './train';

/** Everything that counts towards a level, from the games and the training kept in this browser. */
export function deedsOf(p: Progress, mine: Mine[], days: number[]): Deeds {
  return { mine, solved: p.solved, daily: days.length, longest: longest(days), stars: Object.values(p.tower).reduce((a, b) => a + b, 0), floors: Object.keys(p.tower).length, race: p.best.race ?? 0, survival: p.best.survival ?? 0 };
}
export function levelNow(p: Progress, days: number[]): number {
  return level(points(deedsOf(p, mineOf(allDigests(loadGames()), ['You', ...p.me]), days))).n;
}
