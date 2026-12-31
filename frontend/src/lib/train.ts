'use client';
/** Puzzles and progress in training. Progress stays in this browser, and a backup file carries it along. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Chess } from 'chess.js';
import { dayOf, fromStored, type Memory, type Puzzle, type Stored } from '@/core/puzzles';
import { reviewGame, toMoves } from '@/core/review';
import type { ReviewedMove } from '@/core/types';
import { BASE_PATH, JUDGE } from './engine';

export interface Progress {
  /** The names you play under. */
  me: string[];
  memory: Record<string, Memory>;
  /** Daily puzzles, by day: how many wrong tries it took, and whether the answer was shown. */
  daily: Record<string, { wrong: number; hints: number; shown?: boolean }>;
  best: { race: number; survival: number };
  solved: number;
  /** How many were solved on the latest day. */
  tally: { day: number; n: number };
  /** Floors of the tower won, with their stars. */
  tower: Record<string, number>;
}
const KEY = 'checkmate.train.v1', EMPTY: Progress = { me: [], memory: {}, daily: {}, best: { race: 0, survival: 0 }, solved: 0, tally: { day: 0, n: 0 }, tower: {} };
let now: Progress | null = null;
const subs = new Set<() => void>();
function read(): Progress {
  if (!now) { try { now = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { now = EMPTY; } }
  return now!;
}
export function progress(patch: (p: Progress) => Partial<Progress>) {
  now = { ...read(), ...patch(read()) };
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* it lasts until the page closes */ }
  subs.forEach((f) => f());
}
/** One more puzzle solved, today. */
export const oneMore = (p: Progress): Partial<Progress> => { const day = dayOf(new Date()); return { solved: p.solved + 1, tally: { day, n: p.tally.day === day ? p.tally.n + 1 : 1 } }; };
export const useProgress = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, read, () => EMPTY);

let bank: Promise<Puzzle[]> | null = null, ready: Puzzle[] | null = null;
const load = () => (bank ??= fetch(`${BASE_PATH}/data/puzzles.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no puzzles'))))
  .then((all: Stored[]) => (ready = all.map(fromStored))).catch((e) => { bank = null; throw e; }));
/** The puzzles that ship with the app: nothing yet, all of them, or a failure that can be tried again. */
export function useBank(): { all: Puzzle[] | null; failed: boolean; retry: () => void } {
  const [all, setAll] = useState(ready), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    load().then((p) => { if (on) { setAll(p); setFailed(false); } }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, [turn]);
  return { all, failed, retry: () => { setFailed(false); setTurn((t) => t + 1); } };
}

/** Rates one move and says why. The move before it is given along, so that a missed chance is seen as one. */
export async function rateMove(fen: string, uci: string, lead: Puzzle['lead'], signal?: AbortSignal): Promise<ReviewedMove> {
  const g = new Chess(lead?.fen ?? fen);
  for (const m of lead ? [lead.uci, uci] : [uci]) g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const { moves } = await reviewGame(toMoves(g), JUDGE, { nodes: 120_000, signal });
  return moves[moves.length - 1];
}
