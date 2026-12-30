'use client';
import type { GameReview } from '@/core/types';
import { winOf } from '@/core/winprob';
import { RATING_LABEL } from './art';

type Score = { cp?: number; mate?: number };
export function scoreText(s?: Score): string {
  if (!s || (s.cp === undefined && s.mate === undefined)) return '0.0';
  if (s.mate !== undefined) return s.mate === 0 ? '#' : `M${Math.abs(s.mate)}`;
  const v = s.cp! / 100;
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
}
/** White's share of the bar, 0 to 100. A finished mate belongs to whoever gave it. */
export const whiteShare = (s: Score | undefined, matedSide?: 'w' | 'b') =>
  s?.mate === 0 ? (matedSide === 'w' ? 0 : 100) : winOf(s);

export function EvalBar({ score, flipped, mated }: { score?: Score; flipped?: boolean; mated?: 'w' | 'b' }) {
  const share = whiteShare(score, mated);
  const white = share >= 50;
  return (
    <div className="evalbar" data-flipped={flipped || undefined} role="img" aria-label={`Evaluation ${scoreText(score)}, White ${Math.round(share)} percent`}
      style={{ '--share': `${Math.max(3, Math.min(97, share))}%` } as React.CSSProperties}>
      <i />
      <span data-side={white ? 'w' : 'b'}>{scoreText(score).replace(/[+−]/, '')}</span>
    </div>
  );
}

export function EvalGraph({ review, ply, onPick }: { review: GameReview; ply: number; onPick: (ply: number) => void }) {
  const n = review.moves.length;
  const pts = [winOf(review.startEval), ...review.moves.map((m) => whiteShare(m.evalAfter, m.side === 'w' ? 'b' : 'w'))];
  const X = (i: number) => (i / n) * 1000, Y = (v: number) => 200 - v * 2;
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const pick = (e: React.PointerEvent) => {
    const b = e.currentTarget.getBoundingClientRect();
    onPick(Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))));
  };
  const now = review.moves[ply - 1];
  return (
    <div className="graph" role="slider" tabIndex={0} aria-label="Evaluation graph" aria-valuemin={0} aria-valuemax={n} aria-valuenow={ply}
      aria-valuetext={now ? `${Math.ceil(ply / 2)}${now.side === 'w' ? '.' : '...'} ${now.san}, ${RATING_LABEL[now.rating]}` : 'Start'}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
      onPointerMove={(e) => { if (e.buttons) pick(e); }}>
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden>
        <path className="area" d={`${line}L1000 200L0 200z`} />
        <path className="mid" d="M0 100H1000" />
        <path className="edge" d={line} />
      </svg>
      {review.moves.map((m) => (['brilliant', 'great', 'tricky', 'mistake', 'miss', 'blunder'].includes(m.rating)
        ? <i key={m.ply} className="dot" data-r={m.rating} style={{ left: `${X(m.ply) / 10}%`, top: `${Y(pts[m.ply]) / 2}%` }} /> : null))}
      <i className="cursor" style={{ left: `${X(ply) / 10}%` }} />
    </div>
  );
}
