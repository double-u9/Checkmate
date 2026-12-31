'use client';
import { Chess } from 'chess.js';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { openingLookup } from '@/core/openings';
import { reviewGame, toMoves } from '@/core/review';
import type { GameMove, GameReview } from '@/core/types';
import { BASE_PATH, createPool, ENGINE, engineMessage } from './engine';
import { saveGame, type Game, type Saved } from './games';
import { NODES, type Settings } from './settings';

type Book = ReturnType<typeof openingLookup>;
let book: Promise<Book | undefined> | null = null;
/** The opening book is a bonus: without it a review still works, only without Book moves. */
export function loadBook(): Promise<Book | undefined> {
  book ??= fetch(`${BASE_PATH}/data/openings.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no book'))))
    .then((t) => openingLookup(t)).catch(() => { book = null; return undefined; });
  return book;
}

export type ReviewState =
  | { status: 'working'; done: number; total: number }
  | { status: 'ready'; review: GameReview; saved?: Saved }
  | { status: 'error'; message: string };

/** The review being worked out. It belongs to the app and not to a screen, so it goes on while you look at something else. */
interface Job { id: string; state: ReviewState; stop: () => void }
let job: Job | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const listen = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useJob = () => useSyncExternalStore(listen, () => job, () => null);

function startJob(game: Game, moves: GameMove[], depth: Settings['depth']) {
  job?.stop();
  const stop = new AbortController(), pool = createPool();
  const set = (state: ReviewState) => { if (stop.signal.aborted) return; job = { ...mine, state }; tell(); };
  const mine: Job = { id: game.id, state: { status: 'working', done: 0, total: moves.length + 1 }, stop: () => { stop.abort(); pool.close(); } };
  job = mine; tell();
  void (async () => {
    try {
      const review: GameReview = await reviewGame(moves, pool, {
        nodes: NODES[depth], book: await loadBook(), signal: stop.signal, result: game.result,
        onProgress: (done, total) => set({ status: 'working', done, total }),
      });
      if (stop.signal.aborted) return;
      review.made = { engine: ENGINE, nodes: NODES[depth], at: Date.now() };
      const saved = saveGame({ ...game, review, savedAt: Date.now() });
      set({ status: 'ready', review, saved });
    } catch (e) { set({ status: 'error', message: engineMessage(e) }); }
    finally { pool.close(); }
  })();
}

export function useReview(game: Game, depth: Settings['depth']) {
  const moves = useMemo(() => { const c = new Chess(); c.loadPgn(game.pgn); return toMoves(c); }, [game.pgn]);
  const now = useJob();
  const [redo, setRedo] = useState(false);
  const mine = now?.id === game.id ? now : null;
  useEffect(() => {
    if ((!game.review || redo) && job?.id !== game.id) startJob(game, moves, depth);
    // Depth changes apply to the next run, not to the one in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, moves, redo]);

  const state: ReviewState = mine?.state ?? (game.review && !redo ? { status: 'ready', review: game.review } : { status: 'working', done: 0, total: moves.length + 1 });
  const again = () => { setRedo(true); startJob(game, moves, depth); };
  return { moves, state, again };
}
