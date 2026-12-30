'use client';
import { Pause, Play, SkipForward, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { GameReview } from '@/core/types';
import { numbered } from '@/core/explain';
import type { Game } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { cueFor, play, playRating } from '@/lib/sound';
import { Badge } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { Dialog } from '@/ui/Dialog';
import { RATING_LABEL } from '@/ui/art';

type Shot = { kind: 'title' | 'end'; ms: number } | { kind: 'cut' | 'move' | 'moment'; ply: number; ms: number };

/** The story of the game in about a minute: its key moments, each with the moves that led to it. */
export function Film({ game, review, flipped, onClose }: { game: Game; review: GameReview; flipped: boolean; onClose: () => void }) {
  const shots = useMemo(() => {
    const out: Shot[] = [{ kind: 'title', ms: 2600 }];
    let at = 0;
    const n = review.moves.length;
    // The final move closes the film when the game ended on the board.
    const stops = [...new Set([...review.keyMoments, ...(review.moves[n - 1].san.endsWith('#') ? [n] : [])])];
    for (const k of stops) {
      const from = Math.max(at, k - 3);
      if (from > at) out.push({ kind: 'cut', ply: from, ms: 900 });
      for (let p = from + 1; p < k; p++) out.push({ kind: 'move', ply: p, ms: 750 });
      const words = review.moves[k - 1].explanation.split(' ').length;
      out.push({ kind: 'moment', ply: k, ms: 1800 + words * 190 });
      at = k;
    }
    out.push({ kind: 'end', ms: 0 });
    return out;
  }, [review]);
  // A film that was left half way goes on from there; a finished one starts over.
  const [kept, setI] = useKept(`review:${game.id}:film-at`, 0);
  const i = Math.min(kept, shots.length - 1);
  const close = () => { if (i === shots.length - 1) setI(0); onClose(); };
  const [paused, setPaused] = useState(false);
  const shot = shots[i];

  useEffect(() => {
    if ('ply' in shot && shot.ply) {
      const m = review.moves[shot.ply - 1];
      if (shot.kind !== 'cut') play(cueFor(m.san));
      if (shot.kind === 'moment') playRating(m.rating);
    }
  }, [shot, review]);
  useEffect(() => {
    if (paused || !shot.ms) return;
    const t = setTimeout(() => setI((v) => Math.min(shots.length - 1, v + 1)), shot.ms);
    return () => clearTimeout(t);
  }, [shot, paused, shots.length, setI]);

  const ply = 'ply' in shot ? shot.ply : shot.kind === 'end' ? review.moves.length : 0;
  const move = review.moves[ply - 1];
  const moment = shot.kind === 'moment';
  const skip = () => { const next = shots.findIndex((s, k) => k > i && (s.kind === 'moment' || s.kind === 'end')); setI(next < 0 ? shots.length - 1 : next); };
  return (
    <Dialog title="Film of the game" onClose={close} bare>
      <div className="film-stage" data-kind={shot.kind} data-r={moment ? move.rating : undefined}>
        <div className="film-board" style={{ transformOrigin: move ? `${((flipped ? 7 - 'abcdefgh'.indexOf(move.to[0]) : 'abcdefgh'.indexOf(move.to[0])) + 0.5) * 12.5}% ${((flipped ? Number(move.to[1]) - 1 : 8 - Number(move.to[1])) + 0.5) * 12.5}%` : undefined }}>
          <Board fen={move?.after ?? review.moves[0].before} flipped={flipped} last={shot.kind === 'cut' ? null : move} badge={moment ? { square: move.to, rating: move.rating } : null} />
        </div>
        <div className="film-text" aria-live="polite">
          {shot.kind === 'title' && <><h2>{game.white}<em>vs</em>{game.black}</h2><p>{[game.event, game.date].filter(Boolean).join(', ') || 'The film of the game'}</p></>}
          {(shot.kind === 'move' || shot.kind === 'cut') && move && <p className="film-san">{numbered(move.before, [move.san])}</p>}
          {moment && <><h2 key={shot.ply} className="arrive"><Badge rating={move.rating} size={40} />{RATING_LABEL[move.rating]}</h2><p className="film-san">{numbered(move.before, [move.san])}</p><p>{move.explanation}</p></>}
          {shot.kind === 'end' && <><h2>{game.result === '*' ? 'Unfinished' : game.result.replace('1/2-1/2', '½–½').replace('-', '–')}</h2><p>{game.white} {review.white.accuracy.toFixed(1)}, {game.black} {review.black.accuracy.toFixed(1)} accuracy</p>
            <div className="row"><button className="btn red" onClick={() => setI(0)}>Watch again</button><button className="btn" onClick={close}>Back to the review</button></div></>}
        </div>
      </div>
      <div className="film-bar">
        <button className="icon" onClick={() => setPaused((v) => !v)} aria-label={paused ? 'Play' : 'Pause'}>{paused ? <Play /> : <Pause />}</button>
        <div className="bar" aria-hidden><i style={{ width: `${(i / (shots.length - 1)) * 100}%` }} /></div>
        <button className="icon" onClick={skip} aria-label="Next moment"><SkipForward /></button>
        <button className="icon" onClick={close} aria-label="Close the film"><X /></button>
      </div>
    </Dialog>
  );
}
