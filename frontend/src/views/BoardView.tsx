'use client';
import { Chess } from 'chess.js';
import { ChevronLeft, ChevronRight, Copy, Flame, FlipVertical2, Pencil, Radar, RotateCcw, Swords, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { attackersOf, legalCapturers, exchange, name, other, parseBoard, sideOf } from '@/core/board';
import { numbered, sanLine } from '@/core/explain';
import { fenOf, problemWith } from '@/core/position';
import { toMoves } from '@/core/review';
import type { Analysis } from '@/core/types';
import { ask, engineMessage } from '@/lib/engine';
import { fromPgn } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { cueFor, play } from '@/lib/sound';
import { loadBook } from '@/lib/useReview';
import { Board, type Arrow } from '@/ui/Board';
import { Editor, EMPTY } from '@/ui/Editor';
import { EvalBar, scoreText } from '@/ui/Eval';
import { MoveList } from '@/ui/MoveList';
import { EmbedMaker } from './Embed';
import { open } from './Bring';

const START = new Chess().fen();

export function BoardView({ start: given }: { start?: string }) {
  const editing = given?.startsWith('edit/'), start = editing ? given!.slice(5) : given;
  const valid = useMemo(() => { if (!start) return START; try { return new Chess(start).fen(); } catch { return null; } }, [start]);
  const [kept, setKept] = useKept(`board:${start ?? ''}`, { root: valid ?? START, line: [] as string[], at: 0 });
  const { root, line, at } = kept;
  const [flipped, setFlipped] = useKept(`board:${start ?? ''}:flip`, false);
  const [edit, setEdit] = useState<{ squares: string[]; turn: 'w' | 'b'; castling: string } | null>(() => (editing && start ? { squares: parseBoard(start), turn: start.split(' ')[1] === 'b' ? 'b' : 'w', castling: (start.split(' ')[2] ?? '').replace('-', '') } : null));
  const [radar, setRadar] = useState(false);
  const [heat, setHeat] = useState(false);
  const [on, setOn] = useState(true);
  const [error, setError] = useState(valid || editing ? '' : 'That position could not be read, so this is the starting position.');
  const [found, setFound] = useState<Analysis | null>(null);
  const [opening, setOpening] = useState('');
  const [copied, setCopied] = useState(false);

  const moves = useMemo(() => { const g = new Chess(root); line.forEach((s) => g.move(s)); return toMoves(g); }, [root, line]);
  const fen = at ? moves[at - 1].after : root;
  const here = useMemo(() => new Chess(fen), [fen]);
  // Fifty quiet moves only allow a claim, so the board goes on.
  const over = here.isCheckmate() || here.isStalemate() || here.isInsufficientMaterial();

  useEffect(() => {
    if (!on || over || edit) return;
    const stop = new AbortController();
    ask(fen, { depth: 24, movetime: 12000, multipv: 3, onUpdate: (a) => { if (!stop.signal.aborted) setFound(a); } }, stop.signal)
      .then((a) => { setFound(a); setError(''); }).catch((e) => { if (!stop.signal.aborted) setError(engineMessage(e)); });
    return () => stop.abort();
  }, [fen, on, over, edit]);
  useEffect(() => {
    let live = true;
    void loadBook().then((b) => { if (!live) return; const names = moves.slice(0, at).map((m) => b?.(m.after)).filter(Boolean); setOpening(names.length ? `${names.at(-1)!.eco} ${names.at(-1)!.name}` : ''); });
    return () => { live = false; };
  }, [moves, at]);

  const move = (from: string, to: string, promotion?: string) => {
    const m = here.move({ from, to, promotion });
    play(cueFor(m.san));
    setKept({ root, line: [...line.slice(0, at), m.san], at: at + 1 });
  };
  const step = (p: number) => { const n = Math.max(0, Math.min(moves.length, p)); if (n && n !== at) play(cueFor(moves[n - 1].san)); setKept({ root, line, at: n }); };
  useEffect(() => {
    if (edit) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(at - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(at + 1); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const live = on && !over && found?.fen === fen ? found : null;
  const white = here.turn() === 'w' ? 1 : -1;
  const score = here.isCheckmate() ? { mate: 0 } : over ? { cp: 0 } : live?.lines[0] && (live.lines[0].mate !== undefined ? { mate: live.lines[0].mate * white } : { cp: live.lines[0].cp! * white });
  const arrows: Arrow[] = [];
  const marks: Record<string, string> = {};
  if (live?.lines[0]) arrows.push({ from: live.lines[0].pv[0].slice(0, 2), to: live.lines[0].pv[0].slice(2, 4), kind: 'best' });
  if (radar) for (const t of loose(fen)) { arrows.push({ from: t.from, to: t.to, kind: 'threat' }); }
  if (heat) Object.assign(marks, heatmap(fen));

  if (edit) {
    const problem = problemWith(edit.squares, edit.turn);
    return (
      <div className="walk"><div className="stage"><Editor squares={edit.squares} turn={edit.turn} castling={edit.castling} onCastling={(castling) => setEdit({ ...edit, castling })} flipped={flipped} onChange={(squares) => setEdit({ ...edit, squares })} onTurn={(turn) => setEdit({ ...edit, turn })} /></div>
        <div className="side"><h1 className="status">Set up a position</h1><p className="dim">Choose a piece, then tap the squares it belongs on. Tap again to clear a square.</p>
          <div className="row"><button className="btn red" disabled={!!problem} onClick={() => { 
            // A position that was not changed keeps its move counters and its en passant square.
            const next = fenOf(edit.squares, edit.turn, edit.castling), same = next === fenOf(parseBoard(fen), here.turn(), fen.split(' ')[2]);
            if (!same) setKept({ root: next, line: [], at: 0 });
            setEdit(null);
           }}>Use this position</button>
            <button className="btn" onClick={() => setEdit({ squares: EMPTY, turn: 'w', castling: '' })}><Trash2 size={16} />Clear</button>
            <button className="btn" onClick={() => setEdit({ squares: parseBoard(START), turn: 'w', castling: 'KQkq' })}>Start position</button>
            <button className="btn" onClick={() => setFlipped((v) => !v)}><FlipVertical2 size={16} />Turn</button>
            <button className="btn" onClick={() => setEdit(null)}>Cancel</button></div></div></div>
    );
  }
  return (
    <div className="walk">
      <div className="stage"><div className="boardwrap">
        <EvalBar score={score || undefined} flipped={flipped} mated={here.isCheckmate() ? here.turn() : undefined} />
        <Board solid fen={fen} flipped={flipped} movable={over ? null : 'both'} onMove={move} last={at ? moves[at - 1] : null} arrows={arrows} marks={marks} label="Analysis board" />
      </div></div>
      <div className="side">
        <h1 className="status" role="status">{here.isCheckmate() ? `Checkmate. ${here.turn() === 'w' ? 'Black' : 'White'} won` : over ? 'Draw' : `${here.turn() === 'w' ? 'White' : 'Black'} to move`}</h1>
        {opening && <p className="opening">{opening}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="lines" aria-label="Engine lines">
          {!on ? <p className="dim">The engine is off.</p> : over ? <p className="dim">The game is over in this position.</p> : (live?.lines ?? []).slice(0, 3).map((l, i) => {
            const s = sanLine(fen, l.pv, 8);
            return s[0] && <button key={i} onClick={() => move(s[0].from, s[0].to, s[0].promotion)}><b data-side={(l.mate ?? l.cp ?? 0) * white >= 0 ? 'w' : 'b'}>{scoreText(l.mate !== undefined ? { mate: l.mate * white } : { cp: l.cp! * white })}</b><span>{numbered(fen, s.map((m) => m.san))}</span></button>;
          })}
          {on && !over && !live && !error && <p className="dim">Thinking…</p>}
        </div>
        <div className="row toggles">
          <button className="btn" aria-pressed={on} onClick={() => setOn((v) => !v)}>Engine</button>
          <button className="btn" aria-pressed={radar} onClick={() => setRadar((v) => !v)}><Radar size={16} />Loose pieces</button>
          <button className="btn" aria-pressed={heat} onClick={() => setHeat((v) => !v)}><Flame size={16} />Control</button>
          <button className="btn" onClick={() => setFlipped((v) => !v)}><FlipVertical2 size={16} />Turn</button>
        </div>
        {moves.length > 0 && <MoveList moves={moves} ply={at} onPick={step} />}
        <div className="row pager">
          <button className="btn" onClick={() => step(at - 1)} disabled={!at} aria-label="Previous move"><ChevronLeft size={18} /></button>
          <button className="btn" onClick={() => step(at + 1)} disabled={at >= moves.length} aria-label="Next move"><ChevronRight size={18} /></button>
          {moves.length > 1 && <button className="btn red" onClick={() => { const g = new Chess(root); line.forEach((s) => g.move(s)); open(fromPgn(g.pgn())); }}>Review these moves</button>}
        </div>
        <div className="row">
          <button className="btn" onClick={() => { setEdit({ squares: parseBoard(fen), turn: here.turn(), castling: fen.split(' ')[2] }); }}><Pencil size={16} />Set up</button>
          {(line.length > 0 || root !== (valid ?? START)) && <button className="btn" onClick={() => setKept({ root: valid ?? START, line: [], at: 0 })}><RotateCcw size={16} />Start again</button>}
          <button className="btn" onClick={() => go(`play/${encodeURIComponent(fen)}`)}><Swords size={16} />Play from here</button>
          <button className="btn" onClick={() => navigator.clipboard.writeText(fen).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => setError('This browser blocked copying.'))}><Copy size={16} />{copied ? 'Copied' : 'Copy FEN'}</button>
          <EmbedMaker what={encodeURIComponent(fen)} flipped={flipped} />
        </div>
      </div>
    </div>
  );
}

/** Pieces of either side that can be won right now, with the piece that wins them. */
function loose(fen: string) {
  const b = parseBoard(fen);
  return b.flatMap((p, i) => {
    if (!p || p.toLowerCase() === 'k') return [];
    const them = other(sideOf(p)!);
    return exchange(b, i, them) > 0 ? [{ from: name(legalCapturers(b, i, them)[0]), to: name(i) }] : [];
  });
}
/** Who controls each square: light for White, dark for Black, stronger with more attackers. */
function heatmap(fen: string): Record<string, string> {
  const b = parseBoard(fen);
  const out: Record<string, string> = {};
  for (let i = 0; i < 64; i++) {
    const d = attackersOf(b, i, 'w').length - attackersOf(b, i, 'b').length;
    if (d) out[name(i)] = d > 0 ? `rgba(255,255,255,${Math.min(0.75, 0.25 * d)})` : `rgba(0,0,0,${Math.min(0.75, 0.25 * -d)})`;
  }
  return out;
}
