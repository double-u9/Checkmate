'use client';
import { RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { play } from '@/lib/sound';
import { Board } from './Board';
import { Dialog } from './Dialog';

export interface LastMove { before: string; after: string; from: string; to: string; san: string }

/** The mate once more, at a fifth of the speed, with the camera on the square where it happens. */
export function SlowMate({ move, flipped, onClose }: { move: LastMove; flipped: boolean; onClose: () => void }) {
  const [take, setTake] = useState(1);
  const [stage, setStage] = useState<'before' | 'move' | 'end'>('before');
  useEffect(() => {
    const t = [setTimeout(() => setStage('move'), 900), setTimeout(() => play('end'), 2950), setTimeout(() => setStage('end'), 5600)];
    return () => t.forEach(clearTimeout);
  }, [take]);
  const again = () => { setStage('before'); setTake((n) => n + 1); };
  return (
    <Dialog title="The mate, slowly" onClose={onClose} bare>
      <div className="slowmo" data-stage={stage}>
        <Board key={take} fen={stage === 'before' ? move.before : move.after} last={stage === 'before' ? null : move} flipped={flipped} slow />
        <p className="film-san" dir="ltr">{stage === 'before' ? '…' : move.san}</p>
      </div>
      <div className="film-bar">
        <button className="btn red" onClick={again} disabled={stage !== 'end'}><RotateCcw size={18} />Watch again</button>
        <span style={{ flex: 1 }} />
        <button className="icon" onClick={onClose} aria-label="Close"><X /></button>
      </div>
    </Dialog>
  );
}
