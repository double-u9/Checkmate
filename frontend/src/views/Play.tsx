'use client';
import { Chess } from 'chess.js';
import { Flag, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReviewedMove, Side } from '@/core/types';
import { ask, engineMessage } from '@/lib/engine';
import { fromPgn } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { updateSettings, useSettings } from '@/lib/settings';
import { cueFor, play, playRating } from '@/lib/sound';
import { loadBook } from '@/lib/useReview';
import { reviewGame, toMoves, type Analyser } from '@/core/review';
import { RATING_LABEL } from '@/ui/art';
import { Badge } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { Finale, type Outcome } from './Finale';
import { open } from './Home';

const LEVELS = [
  { name: 'Pawn', skill: 0, ms: 40, slip: 0.45 }, { name: 'Knight', skill: 1, ms: 60, slip: 0.22 }, { name: 'Bishop', skill: 4, ms: 100, slip: 0.08 },
  { name: 'Rook', skill: 9, ms: 200, slip: 0 }, { name: 'Queen', skill: 14, ms: 400, slip: 0 }, { name: 'King', skill: 20, ms: 1200, slip: 0 },
];
/** Rates on the same engine the opponent uses, at full strength. */
const JUDGE: Analyser = { size: 1, analyse: (fen, opts, signal) => ask(fen, opts, signal) };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PlayView({ start }: { start?: string }) {
  const [setup, setSetup] = useKept<{ level: number; side: Side; fen?: string; id: string } | null>(`play:${start ?? ''}`, null);
  const newId = () => Date.now().toString(36);
  const [level, setLevel] = useState(1);
  const [side, setSide] = useState<Side | 'r'>('w');
  const { live } = useSettings();
  if (setup) return <Match key={setup.id} {...setup} onNew={() => setSetup(null)} onAgain={() => setSetup({ ...setup, id: newId() })} />;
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
      <label className="check"><input type="checkbox" checked={live} onChange={(e) => updateSettings({ live: e.target.checked })} />Rate my moves as I play</label>
      {start && <p className="dim">The game starts from the position on your board.</p>}
      <button className="btn red big" onClick={() => setSetup({ level, side: side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side, fen: start, id: newId() })}>Start</button>
    </div>
  );
}

function Match({ id, level, side, fen: from, onNew, onAgain }: { id: string; level: number; side: Side; fen?: string; onNew: () => void; onAgain: () => void }) {
  const [line, setLine] = useKept<string[]>(`match:${id}`, []);
  const g = useMemo(() => { const c = new Chess(from); line.forEach((s) => c.move(s)); return c; }, [from, line]);
  const fen = g.fen();
  const [resigned, setResigned] = useKept(`match:${id}:over`, false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState<{ from: string; to: string } | null>(null);
  const [try_, setTry] = useState(0);
  const L = LEVELS[level];
  const { live } = useSettings();
  /** Ratings of your moves, by the moves that led to them, so that taking back keeps them right. */
  const [rated, setRated] = useKept<Record<string, ReviewedMove>>(`match:${id}:rated`, {});
  const known = useRef(rated);
  const history = useMemo(() => ({ moves: toMoves(g), over: g.isGameOver(), turn: g.turn() }), [g]);
  const over = history.over || resigned;
  const mine = history.turn === side;
  const last = history.moves[history.moves.length - 1];

  useEffect(() => {
    if (resigned || mine) return;
    const stop = new AbortController();
    (async () => {
      try {
        // Your move is rated first, so that it lands before the engine answers.
        const you = history.moves[history.moves.length - 1];
        if (live && you && you.side === side && !known.current[line.join(' ')]) {
          const book = await loadBook();
          if (stop.signal.aborted) return;
          const { moves } = await reviewGame(history.moves.slice(-2), JUDGE, { earlier: history.moves.slice(0, -2), nodes: 70_000, book, signal: stop.signal });
          if (stop.signal.aborted) return;
          const got = moves[moves.length - 1];
          known.current = { ...known.current, [line.join(' ')]: got };
          setRated(known.current); playRating(got.rating);
          await wait(['brilliant', 'blunder'].includes(got.rating) ? 1300 : 750);
        }
        if (stop.signal.aborted || history.over) return;
        const [r] = await Promise.all([ask(fen, { skill: L.skill, movetime: L.ms, multipv: L.slip ? 4 : 1 }, stop.signal), wait(live ? 150 : 450)]);
        if (stop.signal.aborted) return;
        // The two easiest levels sometimes pick a lesser move, but never walk into mate in one.
        const others = r.lines.filter((l) => l.mate === undefined || l.mate > 0);
        const move = Math.random() < L.slip && others.length > 1 ? others[1 + Math.floor(Math.random() * (others.length - 1))].pv[0] : r.bestmove;
        const { san } = new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
        play(cueFor(san)); setLine((l) => [...l, san]);
      } catch (e) { if (!stop.signal.aborted) setError(engineMessage(e)); }
    })();
    return () => stop.abort();
  }, [fen, history, line, resigned, side, live, mine, L, try_, setLine, setRated]);

  // The engine's reply keeps the rating of your last move in view.
  const now = rated[line.join(' ')], yours = now ?? rated[line.slice(0, -1).join(' ')];
  const shown = history.moves.map((m) => { const r = rated[line.slice(0, m.ply).join(' ')]; return r ? { ...r, ply: m.ply } : m; });

  const text = resigned ? 'You resigned' : g.isCheckmate() ? (g.turn() === side ? 'Checkmate. The engine won' : 'Checkmate. You won') : g.isStalemate() ? 'Draw by stalemate' : g.isThreefoldRepetition() ? 'Draw by repetition'
    : g.isInsufficientMaterial() ? 'Draw, not enough pieces to mate' : g.isDraw() ? 'Draw by the fifty-move rule' : mine ? (g.inCheck() ? 'You are in check' : 'Your move') : 'The engine is thinking…';
  // The ending plays once, when the game ends in front of you, and not when you come back to a finished game.
  const stage = useRef<HTMLDivElement>(null);
  const [ending, setEnding] = useState(false);
  const wasOver = useRef(over);
  useEffect(() => {
    if (over === wasOver.current) return;
    wasOver.current = over;
    if (!over) return;
    const t = setTimeout(() => setEnding(true), g.isCheckmate() ? 1500 : 500);
    return () => { clearTimeout(t); };
  }, [over, g]);
  const outcome: Outcome = resigned ? 'loss' : g.isCheckmate() ? (g.turn() === side ? 'loss' : 'win') : 'draw';
  const count = Math.ceil(history.moves.length / 2), played = `${count} ${count === 1 ? 'move' : 'moves'}`;
  const how = resigned ? `You resigned after ${played}.` : g.isCheckmate() ? `Checkmate after ${played} against ${L.name}.` : `${text.replace('Draw by', 'By').replace('Draw, not', 'Not')}, after ${played} against ${L.name}.`;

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


  return (
    <div className="walk">
      <div className="stage" ref={stage}>
        <Board fen={fen} flipped={side === 'b'} movable={over ? null : mine ? side : null} onMove={move} last={last} badge={now ? { square: now.to, rating: now.rating } : null} arrows={hint ? [{ ...hint, kind: 'best' }] : []} label={`Game against the engine, ${L.name}`} />
      </div>
      <div className="side">
        <h1 className="status" role="status" data-out={over ? outcome : undefined}>{text}</h1>
        {error && <p className="error" role="alert">{error} <button className="link" onClick={() => { setError(''); setTry((v) => v + 1); }}>Try again</button></p>}
        {live && history.moves.length > 0 && (
          <section className="coach live" data-tone={yours?.rating === 'brilliant' ? 'win' : undefined} aria-live="polite" key={yours ? `${yours.san}${yours.after}` : 'none'}>
            {yours ? <><header><Badge rating={yours.rating} size={44} /><div><h2>{RATING_LABEL[yours.rating]}</h2><small>Your move, {yours.san}</small></div></header><p>{yours.explanation}</p><small className="dim">Quick rating. The review afterwards looks deeper.</small></>
              : <p>Each move you play is rated here.</p>}
          </section>
        )}
        {over && <div className="row">{history.moves.length > 0 && <button className="btn red big" onClick={review}>Review this game</button>}<button className="btn" onClick={onAgain}><RotateCcw size={18} />Play again</button></div>}
        <div className="row">
          {!over && <button className="btn" onClick={help} disabled={!mine}><Lightbulb size={18} />Hint</button>}
          <button className="btn" onClick={undo} disabled={history.moves.length < (side === 'w' ? 1 : 2) || (!mine && !over)}><Undo2 size={18} />Take back</button>
          {!over && <button className="btn" onClick={() => setResigned(true)} disabled={!history.moves.length}><Flag size={18} />Resign</button>}
          <button className="btn" onClick={onNew}>New game</button>
        </div>
        {history.moves.length > 0 && <MoveList moves={shown} ply={history.moves.length} onPick={() => undefined} />}
      </div>
      {ending && over && <Finale outcome={outcome} how={how} fen={fen} side={side} flipped={side === 'b'} rated={shown.filter((m): m is ReviewedMove => 'rating' in m)} over={() => stage.current?.querySelector('.board')?.getBoundingClientRect()} onReview={review} onAgain={onAgain} onClose={() => setEnding(false)} />}
    </div>
  );
}
