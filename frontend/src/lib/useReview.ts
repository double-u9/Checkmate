'use client';
import { Chess } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import { openingLookup } from '@/core/openings';
import { reviewGame, toMoves } from '@/core/review';
import type { GameReview } from '@/core/types';
import { BASE_PATH, createPool, engineMessage } from './engine';
import { saveGame, type Game } from './games';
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
  | { status: 'ready'; review: GameReview }
  | { status: 'error'; message: string };

export function useReview(game: Game, depth: Settings['depth']) {
  const moves = useMemo(() => { const c = new Chess(); c.loadPgn(game.pgn); return toMoves(c); }, [game.pgn]);
  const [run, setRun] = useState(0);
  const [state, setState] = useState<ReviewState>(() => (game.review
    ? { status: 'ready', review: game.review } : { status: 'working', done: 0, total: moves.length + 1 }));

  useEffect(() => {
    if (game.review && run === 0) return;
    const stop = new AbortController();
    const pool = createPool();
    (async () => {
      try {
        const lookup = await loadBook();
        const review = await reviewGame(moves, pool, {
          nodes: NODES[depth], book: lookup, signal: stop.signal,
          onProgress: (done, total) => { if (!stop.signal.aborted) setState({ status: 'working', done, total }); },
        });
        if (stop.signal.aborted) return;
        saveGame({ ...game, review, savedAt: Date.now() });
        setState({ status: 'ready', review });
      } catch (e) {
        if (!stop.signal.aborted) setState({ status: 'error', message: engineMessage(e) });
      } finally { pool.close(); }
    })();
    return () => { stop.abort(); pool.close(); };
    // Depth changes apply to the next run, not to the one in progress.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, moves, run]);

  const again = () => { setState({ status: 'working', done: 0, total: moves.length + 1 }); setRun((r) => r + 1); };
  return { moves, state, again };
}
