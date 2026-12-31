'use client';
/** A game of Chess960 against the engine. */
import { Copy, Flag, Lightbulb, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { castles, engineFen, ninePgn, playOut, type Nine } from '@/core/c960';
import { LEVELS } from '@/core/levels';
import { reviewGame } from '@/core/review';
import type { GameMove, Rating, ReviewedMove, Side } from '@/core/types';
import { moveAccuracy, winOf } from '@/core/winprob';
import { ask, engineMessage } from '@/lib/engine';
import { useKept } from '@/lib/keep';
import { useSettings } from '@/lib/settings';
import { cueFor, play, playRating } from '@/lib/sound';
import { RATING_LABEL } from '@/ui/art';
import { Badge } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { Finale, type Outcome } from './Finale';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NODES = 70_000;

/** Rates the last move. The usual review does it, on positions that the engine is given with their castling rights. */
async function rate(states: Nine[], move: GameMove, signal: AbortSignal): Promise<ReviewedMove> {
  const [before, after] = states.slice(-2), full = new Map([[before.fen, engineFen(before)], [after.fen, engineFen(after)]]);
  const analyse = (fen: string, o: object, s?: AbortSignal) => ask(full.get(fen) ?? fen, { ...o, nine: true }, s);
  if (!move.san.startsWith('O-O')) {
    const got = (await reviewGame([move], { size: 1, analyse }, { nodes: NODES, signal })).moves[0];
    // Castling is a choice too, which the count of ordinary moves leaves out.
    return got.rating === 'forced' && castles(before).length ? { ...got, rating: 'best', explanation: 'The engine sees nothing better.' } : got;
  }
  const a = await analyse(before.fen, { nodes: NODES }, signal), b = move.san.endsWith('#') ? null : await analyse(after.fen, { nodes: NODES }, signal);
  const best = a.lines[0], win = winOf(best), now = b ? 100 - winOf(b.lines[0]) : 100, loss = best?.pv[0] === move.uci ? 0 : Math.max(0, win - now);
  const rating: Rating = loss < 0.5 ? 'best' : loss < 2 ? 'excellent' : loss < 5 ? 'good' : loss < 10 ? 'inaccuracy' : loss < 20 ? 'mistake' : 'blunder';
  const line = b?.lines[0], s = move.side === 'w' ? -1 : 1;
  return { ...move, rating, winBefore: win, winAfter: now, loss, accuracy: moveAccuracy(loss), evalAfter: !line ? { mate: 0 } : line.mate !== undefined ? { mate: line.mate * s } : { cp: (line.cp ?? 0) * s },
    explanation: loss < 5 ? 'You castle. The king is safer and the rook comes into play.' : 'Another move was better here.' };
}

export function Match960({ id, level, side, n, onNew, onAgain }: { id: string; level: number; side: Side; n: number; onNew: () => void; onAgain: (n: number) => void }) {
  const [line, setLine] = useKept<string[]>(`match:${id}`, []), [resigned, setResigned] = useKept(`match:${id}:over`, false);
  const [rated, setRated] = useKept<Record<string, ReviewedMove>>(`match:${id}:rated`, {}), known = useRef(rated);
  const { live } = useSettings(), L = LEVELS[level];
  const g = useMemo(() => playOut(n, line), [n, line]), state = g.states[g.states.length - 1];
  const over = !!g.over || resigned, turn = state.fen.split(' ')[1] as Side, mine = turn === side;
  const [error, setError] = useState(''), [try_, setTry] = useState(0), [hint, setHint] = useState<{ from: string; to: string } | null>(null), [copied, setCopied] = useState(false);
  /** The move looked back at, after the game. */
  const [at, setAt] = useState<number | null>(null), ply = at ?? line.length;

  useEffect(() => {
    if (resigned || mine) return;
    const stop = new AbortController();
    (async () => {
      try {
        const you = g.moves[g.moves.length - 1], key = line.join(' ');
        if (live && you?.side === side && !known.current[key]) {
          const got = await rate(g.states, you, stop.signal);
          if (stop.signal.aborted) return;
          known.current = { ...known.current, [key]: got }; setRated(known.current); playRating(got.rating);
          await wait(['brilliant', 'blunder'].includes(got.rating) ? 1300 : 750);
        }
        if (stop.signal.aborted || g.over) return;
        const [r] = await Promise.all([ask(engineFen(state), { skill: L.skill, movetime: L.ms, multipv: L.slip ? 4 : 1, nine: true }, stop.signal), wait(live ? 150 : 450)]);
        if (stop.signal.aborted) return;
        const others = r.lines.filter((l) => l.mate === undefined || l.mate > 0);
        const uci = Math.random() < L.slip && others.length > 1 ? others[1 + Math.floor(Math.random() * (others.length - 1))].pv[0] : r.bestmove;
        const next = playOut(n, [...line, uci]).moves[line.length];
        if (!next) throw new Error('The engine gave a move that is not legal here.');
        play(cueFor(next.san)); setLine((l) => [...l, uci]);
      } catch (e) { if (!stop.signal.aborted) setError(engineMessage(e)); }
    })();
    return () => stop.abort();
  }, [g, line, n, state, resigned, mine, side, live, L, try_, setLine, setRated]);

  const can = useMemo(() => {
    if (!mine || over) return [];
    // The king may also be moved to where it lands, when that is no ordinary step of it.
    return castles(state).flatMap((c) => [{ from: c.king, to: c.rook, uci: c.king + c.rook }, ...(Math.abs(c.king.charCodeAt(0) - c.to.charCodeAt(0)) > 1 && c.to !== c.rook ? [{ from: c.king, to: c.to, uci: c.king + c.rook }] : [])]);
  }, [state, mine, over]);
  const shown: (GameMove | ReviewedMove)[] = g.moves.map((m) => { const r = rated[line.slice(0, m.ply).join(' ')]; return r ? { ...r, ply: m.ply } : m; });
  const now = shown[ply - 1], yours = now && 'rating' in now ? now : at === null ? shown[ply - 2] : undefined, told = yours && 'rating' in yours ? yours as ReviewedMove : undefined;
  const reviewed = shown.filter((m): m is ReviewedMove => 'rating' in m);

  const move = (from: string, to: string, promotion?: string) => {
    const uci = can.find((c) => c.from === from && c.to === to)?.uci ?? from + to + (promotion ?? ''), next = playOut(n, [...line, uci]).moves[line.length];
    if (!next) return;
    play(cueFor(next.san)); setHint(null); setLine((l) => [...l, uci]);
  };
  const undo = () => { setLine((l) => l.slice(0, mine && l.length > 1 ? -2 : -1)); setHint(null); setAt(null); setResigned(false); };
  const help = async () => {
    try { const r = await ask(engineFen(state), { movetime: 500, nine: true }); setHint({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4) }); }
    catch (e) { setError(engineMessage(e)); }
  };
  const lost = resigned || (g.over === 'mate' && mine), outcome: Outcome = lost ? 'loss' : g.over === 'mate' ? 'win' : 'draw';
  const copy = () => {
    const who = `Engine, ${L.name}`, result = !over ? '*' : outcome === 'draw' ? '1/2-1/2' : (outcome === 'win') === (side === 'w') ? '1-0' : '0-1';
    void navigator.clipboard?.writeText(ninePgn(n, g.moves, { Event: 'Chess960 against the engine', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), White: side === 'w' ? 'You' : who, Black: side === 'b' ? 'You' : who, Result: result })).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => undefined);
  };
  const stage = useRef<HTMLDivElement>(null), [ending, setEnding] = useState(false), wasOver = useRef(over);
  useEffect(() => {
    if (over === wasOver.current) return;
    wasOver.current = over; if (!over) return;
    const t = setTimeout(() => setEnding(true), g.over === 'mate' ? 1500 : 500); return () => clearTimeout(t);
  }, [over, g.over]);

  const count = Math.ceil(line.length / 2), played = `${count} ${count === 1 ? 'move' : 'moves'}`;
  const DRAW = { stalemate: 'Draw by stalemate', repetition: 'Draw by repetition', material: 'Draw, not enough pieces to mate', fifty: 'Draw by the fifty-move rule' };
  const text = resigned ? 'You resigned' : g.over === 'mate' ? (mine ? 'Checkmate. The engine won' : 'Checkmate. You won') : g.over ? DRAW[g.over] : mine ? (g.moves[line.length - 1]?.san.endsWith('+') ? 'You are in check' : 'Your move') : 'The engine is thinking…';
  const how = resigned ? `You resigned after ${played}.` : g.over === 'mate' ? `Checkmate after ${played} against ${L.name}.` : `${text.replace('Draw by', 'By').replace('Draw, not', 'Not')}, after ${played} against ${L.name}.`;
  const look = g.states[Math.min(ply, g.states.length - 1)].fen, last = g.moves[ply - 1];

  return (
    <div className="walk">
      <div className="stage" ref={stage}>
        <Board solid camera fen={look} more={can} flipped={side === 'b'} movable={over || at !== null ? null : mine ? side : null} onMove={move} last={last} mood={told ? winOf(told.evalAfter) : undefined}
          badge={now && 'rating' in now ? { square: now.to, rating: now.rating } : null} arrows={hint && at === null && !over ? [{ ...hint, kind: 'best' }] : []} label={`Game against the engine, ${L.name}`} />
      </div>
      <div className="side">
        <p className="dim"><b>Chess960</b> · <span>{`Position ${n}`}</span></p>
        <h1 className="status" role="status" data-out={over ? outcome : undefined}>{text}</h1>
        {error && <p className="error" role="alert">{error} <button className="link" onClick={() => { setError(''); setTry((v) => v + 1); }}>Try again</button></p>}
        {can.length > 0 && at === null && <p className="dim">You can castle. Tap your king, then your rook.</p>}
        {live && line.length > 0 && (told || !over) && (
          <section className="coach live" data-tone={told?.rating === 'brilliant' ? 'win' : undefined} aria-live="polite" key={told ? `${told.san}${told.after}` : 'none'}>
            {told ? <><header><Badge rating={told.rating} size={44} /><div><h2>{RATING_LABEL[told.rating]}</h2><small>Your move, {told.san}</small></div></header><p>{told.explanation}</p></> : <p>Each move you play is rated here.</p>}
          </section>
        )}
        {over && <div className="row"><button className="btn red big" onClick={() => onAgain(Math.floor(Math.random() * 960))}><Shuffle size={20} />Another shuffle</button><button className="btn" onClick={() => onAgain(n)}><RotateCcw size={18} />Same position again</button></div>}
        {over && <p className="dim">Game over. Look through it move by move.</p>}
        <div className="row">
          {!over && <button className="btn" onClick={help} disabled={!mine}><Lightbulb size={18} />Hint</button>}
          <button className="btn" onClick={undo} disabled={line.length < (side === 'w' ? 1 : 2) || (!mine && !over)}><Undo2 size={18} />Take back</button>
          {!over && <button className="btn" onClick={() => setResigned(true)} disabled={!line.length}><Flag size={18} />Resign</button>}
          {line.length > 0 && <button className="btn" onClick={copy}><Copy size={18} />{copied ? 'Copied' : 'Copy the game'}</button>}
          {!over && at !== null && <button className="btn red" onClick={() => setAt(null)}>Back to the game</button>}
          <button className="btn" onClick={onNew}>New game</button>
        </div>
        {line.length > 0 && <MoveList moves={shown} ply={ply} onPick={(p) => setAt(p === line.length ? null : p)} />}
      </div>
      {ending && over && <Finale mate={g.over === 'mate' ? last : undefined} outcome={outcome} how={how} fen={state.fen} side={side} flipped={side === 'b'} rated={reviewed} over={() => stage.current?.querySelector('.board')?.getBoundingClientRect()} look="Look through the game" onReview={() => { setEnding(false); setAt(0); }} onAgain={() => onAgain(n)} onClose={() => setEnding(false)} />}
    </div>
  );
}
