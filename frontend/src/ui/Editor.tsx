'use client';
import { useState } from 'react';
import { castlingOf, problemWith, fenOf, placementOf, type Squares64 } from '@/core/position';
import { PIECE_NAME, idx, name } from '@/core/board';
import { Board } from './Board';
import { Piece } from './Badge';

const CASTLING: Record<string, [string, string]> = { K: ['O-O', 'White, short side'], Q: ['O-O-O', 'White, long side'], k: ['O-O', 'Black, short side'], q: ['O-O-O', 'Black, long side'] };
export const EMPTY: Squares64 = Array(64).fill('');
export function Editor({ squares, turn, castling, flipped, doubt = [], onChange, onTurn, onCastling }: {
  squares: Squares64; turn: 'w' | 'b'; /** The castling still allowed, as in a FEN. */ castling: string; flipped?: boolean;
  /** Squares worth a second look, as board indexes. */
  doubt?: number[]; onChange: (s: Squares64) => void; onTurn: (t: 'w' | 'b') => void; onCastling: (c: string) => void;
}) {
  const [tool, setTool] = useState<string>('P');
  const paint = (sq: string) => { const n = squares.slice(); const i = idx(sq); n[i] = tool === n[i] ? '' : tool; onChange(n); };
  const marks = Object.fromEntries(doubt.map((i) => [name(i), 'var(--doubt)']));
  const problem = problemWith(squares, turn), possible = castlingOf(squares);
  return (
    <div className="editor">
      <Palette pieces="kqrbnp" tool={tool} onPick={setTool} />
      <Board fen={problem ? `${placementOf(squares)} ${turn} - - 0 1` : fenOf(squares, turn, castling)} flipped={flipped} onSquare={paint} marks={marks} label="Position editor. Choose a piece, then a square" />
      <Palette pieces="KQRBNP" tool={tool} onPick={setTool} />
      <div className="row between">
        <div className="seg" role="group" aria-label="Side to move">
          <button type="button" aria-pressed={turn === 'w'} onClick={() => onTurn('w')}>White to move</button>
          <button type="button" aria-pressed={turn === 'b'} onClick={() => onTurn('b')}>Black to move</button>
        </div>
        <button type="button" className="btn" aria-pressed={tool === ''} onClick={() => setTool('')}>Eraser</button>
      </div>
      {!problem && possible !== '-' && (
        <fieldset className="castling"><legend>Which castling is still allowed?</legend>
          <div className="row">{[...possible].map((c) => <button key={c} type="button" className="btn" aria-pressed={castling.includes(c)} aria-label={CASTLING[c][1]} onClick={() => onCastling(castling.includes(c) ? castling.replace(c, '') : castling + c)}><Piece code={c < 'a' ? 'K' : 'k'} /><bdi>{CASTLING[c][0]}</bdi></button>)}</div>
          <p className="dim">The squares alone cannot show it. A king or rook may have moved and come back.</p>
        </fieldset>
      )}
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
