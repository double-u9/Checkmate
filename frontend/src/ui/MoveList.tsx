'use client';
import { useEffect, useRef } from 'react';
import type { GameMove, ReviewedMove } from '@/core/types';
import { RATING_LABEL } from './art';
import { Badge } from './Badge';

const LOUD = ['brilliant', 'great', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder'];
export function MoveList({ moves, ply, onPick }: { moves: (GameMove | ReviewedMove)[]; ply: number; onPick: (ply: number) => void }) {
  const box = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('[aria-current]');
    if (!el || !box.current) return;
    const b = box.current;
    b.scrollTo({ top: el.offsetTop - b.clientHeight / 2, left: el.offsetLeft - b.clientWidth / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [ply]);
  const pairs: (GameMove | undefined)[][] = [];
  moves.forEach((m) => {
    if (m.side === 'w' || !pairs.length) pairs.push(m.side === 'w' ? [m, undefined] : [undefined, m]);
    else pairs[pairs.length - 1][1] = m;
  });
  const first = Number(moves[0]?.before.split(' ')[5] ?? 1);
  const cell = (m?: GameMove) => {
    if (!m) return <span className="mv" />;
    const r = 'rating' in m ? (m as ReviewedMove).rating : undefined;
    return (
      <button type="button" className="mv" data-r={r} aria-current={ply === m.ply || undefined} onClick={() => onPick(m.ply)}
        aria-label={r ? `${m.san}, ${RATING_LABEL[r]}` : m.san}>
        {m.san}{r && LOUD.includes(r) && <Badge rating={r} size={16} />}
      </button>
    );
  };
  return (
    <ol className="moves" ref={box} aria-label="Moves">
      {pairs.map((p, i) => <li key={i}><span className="no">{first + i}</span>{cell(p[0])}{cell(p[1])}</li>)}
    </ol>
  );
}
