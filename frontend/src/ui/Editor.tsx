'use client';
import { useRef, useState } from 'react';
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
  // A piece can be dragged to another square, onto the board from the rows around it, or off the board.
  const box = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null), start = useRef<{ code: string; from: number | null; x: number; y: number; on: boolean } | null>(null), drop = useRef(false);
  const [held, setHeld] = useState<{ code: string; from: number | null; size: number } | null>(null);
  const over = (e: React.PointerEvent) => {
    const b = box.current!.querySelector('.board')!.getBoundingClientRect(), x = Math.floor(((e.clientX - b.left) / b.width) * 8), y = Math.floor(((e.clientY - b.top) / b.height) * 8);
    return x < 0 || y < 0 || x > 7 || y > 7 ? null : flipped ? 63 - (y * 8 + x) : y * 8 + x;
  };
  const down = (e: React.PointerEvent) => {
    drop.current = false; if (e.button) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>('[data-code]')?.dataset.code, from = row ? null : over(e), code = row ?? (from === null ? '' : squares[from]);
    if (code) start.current = { code, from, x: e.clientX, y: e.clientY, on: false };
  };
  const drag = (e: React.PointerEvent) => {
    const s = start.current; if (!s || (!s.on && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8)) return;
    if (!s.on) { s.on = true; box.current!.setPointerCapture(e.pointerId); setHeld({ code: s.code, from: s.from, size: box.current!.querySelector('.board')!.clientWidth / 8 }); }
    s.x = e.clientX; s.y = e.clientY; const g = ghost.current; if (g) g.style.translate = `${s.x}px ${s.y}px`;
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current; start.current = null; setHeld(null);
    if (!s?.on) return;
    drop.current = true; if (e.type === 'pointercancel') return;
    const to = over(e), n = squares.slice(); if (to === s.from) return;
    if (s.from !== null) n[s.from] = ''; if (to !== null) n[to] = s.code;
    onChange(n);
  };
  const place = (el: HTMLDivElement | null) => { ghost.current = el; if (el && start.current) el.style.translate = `${start.current.x}px ${start.current.y}px`; };
  const marks = Object.fromEntries(doubt.map((i) => [name(i), 'var(--doubt)']));
  const shown = held && held.from !== null ? squares.map((c, i) => (i === held.from ? '' : c)) : squares;
  const problem = problemWith(shown, turn), possible = castlingOf(squares);
  return (
    <div className="editor" ref={box} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onClickCapture={(e) => { if (drop.current) { drop.current = false; e.stopPropagation(); e.preventDefault(); } }}>
      {held && <div className="ghost" ref={place} style={{ width: held.size, height: held.size }} aria-hidden><Piece code={held.code} /></div>}
      <Palette pieces="kqrbnp" tool={tool} onPick={setTool} />
      <Board fen={problem ? `${placementOf(shown)} ${turn} - - 0 1` : fenOf(shown, turn, castling)} flipped={flipped} onSquare={paint} marks={marks} label="Position editor. Choose a piece, then a square" />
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
      <p className="dim">Tap to place the chosen piece, or drag a piece. Off the board, it is gone.</p>
      {problem && <p className="error" role="status">{problem}</p>}
    </div>
  );
}
function Palette({ pieces, tool, onPick }: { pieces: string; tool: string; onPick: (p: string) => void }) {
  return (
    <div className="palette" role="group" aria-label={pieces < 'a' ? 'White pieces' : 'Black pieces'}>
      {[...pieces].map((p) => <button key={p} data-code={p} type="button" aria-pressed={tool === p} aria-label={`${p < 'a' ? 'White' : 'Black'} ${PIECE_NAME[p.toLowerCase()]}`} onClick={() => onPick(p)}><Piece code={p} /></button>)}
    </div>
  );
}
