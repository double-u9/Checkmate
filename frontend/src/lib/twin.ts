'use client';
import { mineOf, PHASES } from '@/core/me';
import { makeTwin } from '@/core/twin';
import { loadGames } from './games';
import { allDigests } from './mine';
import { myGames } from './mygames';

/** How many of your games a twin can learn from. */
export const twinGames = (me: string[]) => myGames(me).filter((g) => g.fromStart && g.moves.length >= 10).length;
export function loadTwin(me: string[]) {
  const half = mineOf(allDigests(loadGames()), ['You', ...me]).map((m) => m.half);
  const accuracy = PHASES.map((_, k) => { const v = half.map((h) => h.phase[k]).filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
  return makeTwin(myGames(me), accuracy);
}
