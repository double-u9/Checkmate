'use client';
import { Chess } from 'chess.js';
import { Flag, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Side } from '@/core/types';
import { ask, engineMessage } from '@/lib/engine';
import { fromPgn } from '@/lib/games';
import { cueFor, play } from '@/lib/sound';
import { toMoves } from '@/core/review';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { open } from './Home';

const LEVELS = [
  { name: 'Pawn', skill: 0, ms: 40, slip: 0.45 }, { name: 'Knight', skill: 1, ms: 60, slip: 0.22 }, { name: 'Bishop', skill: 4, ms: 100, slip: 0.08 },
  { name: 'Rook', skill: 9, ms: 200, slip: 0 }, { name: 'Queen', skill: 14, ms: 400, slip: 0 }, { name: 'King', skill: 20, ms: 1200, slip: 0 },
];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PlayView({ start }: { start?: string }) {
  const [setup, setSetup] = useState<{ level: number; side: Side; fen?: string; n: number } | null>(null);
  const [level, setLevel] = useState(1);
  const [side, setSide] = useState<Side | 'r'>('w');
  if (setup) return <Match key={setup.n} {...setup} onNew={() => setSetup(null)} onAgain={() => setSetup({ ...setup, n: setup.n + 1 })} />;
  return (
    <div className="setup">
      <h1>Play the engine</h1>
      <p>Then review the game with one tap.</p>
      <fieldset><legend>Strength</legend><div className="levels">
        {LEVELS.map((l, i) => <label key={l.name} data-on={level === i || undefined}><input type="radio" name="level" checked={level === i} onChange={() => setLevel(i)} /><b>{i + 1}</b>{l.name}</label>)}
      </div></fieldset>
      <fieldset><legend>Your side</legend><div className="levels three">
        {([['w', 'White'], ['r', 'Either'], ['b', 'Black']] as const).map(([v, n]) => <label key={v} data-on={side === v || undefined}><input type="radio" name="side" checked={side === v} onChange={() => setSide(v)} />{n}</label>)}
      </div></fieldset>
      {start && <p className="dim">The game starts from the position on your board.</p>}
      <button className="btn red big" onClick={() => setSetup({ level, side: side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side, fen: start, n: 0 })}>Start</button>
    </div>
  );
}

function Match({ level, side, fen: from, onNew, onAgain }: { level: number; side: Side; fen?: string; onNew: () => void; onAgain: () => void }) {
  const [line, setLine] = useState<string[]>([]);
  const g = useMemo(() => { const c = new Chess(from); line.forEach((s) => c.move(s)); return c; }, [from, line]);
  const fen = g.fen();
  const [resigned, setResigned] = useState(false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState<{ from: string; to: string } | null>(null);
  const [try_, setTry] = useState(0);
  const L = LEVELS[level];
  const history = useMemo(() => ({ moves: toMoves(g), over: g.isGameOver(), turn: g.turn() }), [g]);
  const over = history.over || resigned;
  const mine = history.turn === side;
  const last = history.moves[history.moves.length - 1];

  useEffect(() => {
    if (over || mine) return;
    const stop = new AbortController();
    (async () => {
      try {
        const [r] = await Promise.all([ask(fen, { skill: L.skill, movetime: L.ms, multipv: L.slip ? 4 : 1 }, stop.signal), wait(450)]);
        if (stop.signal.aborted) return;
        // The two easiest levels sometimes pick a lesser move, but never walk into mate in one.
        const others = r.lines.filter((l) => l.mate === undefined || l.mate > 0);
        const move = Math.random() < L.slip && others.length > 1 ? others[1 + Math.floor(Math.random() * (others.length - 1))].pv[0] : r.bestmove;
        const { san } = new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
        play(cueFor(san)); setLine((l) => [...l, san]);
      } catch (e) { if (!stop.signal.aborted) setError(engineMessage(e)); }
    })();
    return () => stop.abort();
  }, [fen, over, mine, L, try_]);

  const move = (a: string, b: string, promotion?: string) => {
    const { san } = new Chess(fen).move({ from: a, to: b, promotion });
    play(cueFor(san)); setHint(null); setLine((l) => [...l, san]);
  };
  const undo = () => { setLine((l) => l.slice(0, mine && l.length > 1 ? -2 : -1)); setHint(null); setResigned(false); };
  const help = async () => {
    try { const r = await ask(fen, { movetime: 500 }); setHint({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4) }); }
    catch (e) { setError(engineMessage(e)); }
  };
  const review = () => {
    const g = new Chess(from); line.forEach((s) => g.move(s));
    g.setHeader('White', side === 'w' ? 'You' : `Engine, ${L.name}`); g.setHeader('Black', side === 'b' ? 'You' : `Engine, ${L.name}`);
    g.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.')); g.setHeader('Event', 'Game against the engine');
    if (resigned) g.setHeader('Result', side === 'w' ? '0-1' : '1-0');
    open(fromPgn(g.pgn()));
  };
  const text = resigned ? 'You resigned' : g.isCheckmate() ? (g.turn() === side ? 'Checkmate. The engine won' : 'Checkmate. You won') : g.isStalemate() ? 'Draw by stalemate' : g.isThreefoldRepetition() ? 'Draw by repetition'
    : g.isInsufficientMaterial() ? 'Draw, not enough pieces to mate' : g.isDraw() ? 'Draw by the fifty-move rule' : mine ? (g.inCheck() ? 'You are in check' : 'Your move') : 'The engine is thinking…';

  return (
    <div className="walk">
      <div className="stage">
        <Board fen={fen} flipped={side === 'b'} movable={over ? null : mine ? side : null} onMove={move} last={last} arrows={hint ? [{ ...hint, kind: 'best' }] : []} label={`Game against the engine, ${L.name}`} />
      </div>
      <div className="side">
        <h1 className="status" role="status">{text}</h1>
        {error && <p className="error" role="alert">{error} <button className="link" onClick={() => { setError(''); setTry((v) => v + 1); }}>Try again</button></p>}
        {over && <div className="row">{history.moves.length > 0 && <button className="btn red big" onClick={review}>Review this game</button>}<button className="btn" onClick={onAgain}><RotateCcw size={18} />Play again</button></div>}
        <div className="row">
          {!over && <button className="btn" onClick={help} disabled={!mine}><Lightbulb size={18} />Hint</button>}
          <button className="btn" onClick={undo} disabled={history.moves.length < (side === 'w' ? 1 : 2) || (!mine && !over)}><Undo2 size={18} />Take back</button>
          {!over && <button className="btn" onClick={() => setResigned(true)} disabled={!history.moves.length}><Flag size={18} />Resign</button>}
          <button className="btn" onClick={onNew}>New game</button>
        </div>
        {history.moves.length > 0 && <MoveList moves={history.moves} ply={history.moves.length} onPick={() => undefined} />}
      </div>
    </div>
  );
}
