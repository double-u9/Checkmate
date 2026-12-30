'use client';
import { useState } from 'react';
import { problemWith, fenOf, placementOf, type Squares64 } from '@/core/position';
import { PIECE_NAME, idx, name } from '@/core/board';
import { Board } from './Board';
import { Piece } from './Badge';

export const EMPTY: Squares64 = Array(64).fill('');
export function Editor({ squares, turn, flipped, doubt = [], onChange, onTurn }: {
  squares: Squares64; turn: 'w' | 'b'; flipped?: boolean;
  /** Squares worth a second look, as board indexes. */
  doubt?: number[]; onChange: (s: Squares64) => void; onTurn: (t: 'w' | 'b') => void;
}) {
  const [tool, setTool] = useState<string>('P');
  const paint = (sq: string) => { const n = squares.slice(); const i = idx(sq); n[i] = tool === n[i] ? '' : tool; onChange(n); };
  const marks = Object.fromEntries(doubt.map((i) => [name(i), 'var(--doubt)']));
  const problem = problemWith(squares, turn);
  return (
    <div className="editor">
      <Palette pieces="kqrbnp" tool={tool} onPick={setTool} />
      <Board fen={problem ? `${placementOf(squares)} ${turn} - - 0 1` : fenOf(squares, turn)} flipped={flipped} onSquare={paint} marks={marks} label="Position editor. Choose a piece, then a square" />
      <Palette pieces="KQRBNP" tool={tool} onPick={setTool} />
      <div className="row between">
        <div className="seg" role="group" aria-label="Side to move">
          <button type="button" aria-pressed={turn === 'w'} onClick={() => onTurn('w')}>White to move</button>
          <button type="button" aria-pressed={turn === 'b'} onClick={() => onTurn('b')}>Black to move</button>
        </div>
        <button type="button" className="btn" aria-pressed={tool === ''} onClick={() => setTool('')}>Eraser</button>
      </div>
      {problem && <p className="error" role="status">{problem}</p>}
    </div>
  );
}
function Palette({ pieces, tool, onPick }: { pieces: string; tool: string; onPick: (p: string) => void }) {
  return (
    <div className="palette" role="group" aria-label={pieces < 'a' ? 'White pieces' : 'Black pieces'}>
      {[...pieces].map((p) => <button key={p} type="button" aria-pressed={tool === p} aria-label={`${p < 'a' ? 'White' : 'Black'} ${PIECE_NAME[p.toLowerCase()]}`} onClick={() => onPick(p)}><Piece code={p} /></button>)}
    </div>
  );
}
