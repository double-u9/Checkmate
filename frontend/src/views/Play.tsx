'use client';
import { Chess } from 'chess.js';
import { ArrowRight, ArrowUp, Check, Crown, Flag, Lightbulb, RotateCcw, Shield, Shuffle, Swords, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { seen } from '@/core/fog';
import { choose, says, stars, type Foe } from '@/core/story';
import { TWIN_NEEDS, twinMove } from '@/core/twin';
import type { Task } from '@/core/drills';
import type { ReviewedMove, Side } from '@/core/types';
import { ask, engineMessage, JUDGE } from '@/lib/engine';
import { fromPgn } from '@/lib/games';
import { keep, useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { updateSettings, useSettings } from '@/lib/settings';
import { cueFor, play, playRating, tension } from '@/lib/sound';
import { useProgress } from '@/lib/train';
import { backRank } from '@/core/c960';
import { LEVELS } from '@/core/levels';
import { loadTwin, twinGames } from '@/lib/twin';
import { loadBook } from '@/lib/useReview';
import { winOf } from '@/core/winprob';
import { reviewGame, toMoves } from '@/core/review';
import { RATING_LABEL } from '@/ui/art';
import { Badge, Mark, Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { MicMove } from '@/ui/Mic';
import { MoveList } from '@/ui/MoveList';
import { Ways } from '@/ui/Ways';
import { Finale, type Outcome } from './Finale';
import { open } from './Bring';
import { Match960 } from './Match960';

/** Each strength is a piece, and they stand in a row by what they are worth. */
const MEN = ['p', 'n', 'b', 'r', 'q', 'k'] as const;
const TWIN = { name: 'Twin', skill: 20, ms: 350, slip: 0 };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ways to play that a link can open with the choice already made. */
const PRESETS = ['twin', '960', 'fog'];
export function PlayView({ start: from }: { start?: string }) {
  const preset = from?.startsWith('new') ? PRESETS.find((x) => from === `new/${x}`) ?? 'plain' : undefined, start = preset ? undefined : from;
  const [kept, setSetup] = useKept<{ level: number; side: Side; fen?: string; id: string; twin?: boolean; fog?: boolean; nine?: number } | null>(`play:${start ?? ''}`, null);
  const setup = preset ? null : kept;
  const newId = () => Date.now().toString(36);
  const [level, setLevel] = useState(1);
  const [side, setSide] = useState<Side | 'r'>('w'), [fog, setFog] = useState(preset === 'fog'), { me } = useProgress(), [games] = useState(() => twinGames(me)), ready = games >= TWIN_NEEDS, [twin, setTwin] = useState(preset === 'twin' && ready);
  const { live, music: wanted, sound } = useSettings();
  const [nine, setNine] = useState<number | null>(() => (preset === '960' ? Math.floor(Math.random() * 960) : null)), number = nine ?? 518;
  // A choice that came with a link starts on the ordinary page, so that going back does not ask for it again.
  const begin = (x: NonNullable<typeof kept>) => { setSetup(x); if (preset) { keep('play:', x); go('play'); } };
  if (setup?.nine !== undefined) return <Match960 key={setup.id} id={setup.id} level={setup.level} side={setup.side} n={setup.nine} onNew={() => setSetup(null)} onAgain={(n) => setSetup({ ...setup, nine: n, id: newId() })} />;
  if (setup) return <Match key={setup.id} {...setup} onNew={() => setSetup(null)} onAgain={() => setSetup({ ...setup, id: newId() })} />;
  return (
    <div className="setup match-up">
      {!start && <Ways of="play" now="play" />}
      <header className="across"><h1>Play the computer</h1><p>Then review the game with one tap.</p><i key={twin ? 'twin' : level} aria-hidden><Piece code={twin ? 'n' : MEN[level]} /></i></header>
      {preset && kept && <a className="door" href="#/play"><Swords size={22} aria-hidden /><span><b>You have a game on the board</b><small>Go back to it, or start a new one in its place</small></span><ArrowRight size={18} aria-hidden /></a>}
      <fieldset><legend>Opponent</legend><div className="levels two">
        <label data-on={!twin || undefined}><input type="radio" name="foe" checked={!twin} onChange={() => setTwin(false)} />The engine</label>
        <label data-on={twin || undefined} aria-disabled={!ready || nine !== null}><input type="radio" name="foe" checked={twin} disabled={!ready || nine !== null} onChange={() => setTwin(true)} />Your twin</label>
      </div><small className="dim">{ready ? twin ? `It learned from ${games} games of yours: it repeats your own moves, and elsewhere it plays by your habits and slips as often as you do.` : 'Your twin plays the way you do.' : 'Your twin plays the way you do. It needs three games of yours: play them here, or bring them in and say which name is yours in “My chess”.'}</small></fieldset>
      {!twin && <fieldset><legend>Strength</legend><div className="levels six">
        {LEVELS.map((l, i) => <label key={l.name} data-on={level === i || undefined}><Mark of={MEN[i]} /><input type="radio" name="level" checked={level === i} onChange={() => setLevel(i)} /><b>{i + 1}</b>{l.name}</label>)}
      </div></fieldset>}
      <fieldset><legend>Your side</legend><div className="levels three sides">
        {([['w', 'White'], ['r', 'Either'], ['b', 'Black']] as const).map(([v, n]) => <label key={v} data-v={v} data-on={side === v || undefined}><input type="radio" name="side" checked={side === v} onChange={() => setSide(v)} /><Mark of="k" />{n}</label>)}
      </div></fieldset>
      {!start && <fieldset><legend>Starting position</legend><div className="levels two">
        <label data-on={nine === null || undefined}><input type="radio" name="nine" checked={nine === null} onChange={() => setNine(null)} />The usual one</label>
        <label data-on={nine !== null || undefined}><input type="radio" name="nine" checked={nine !== null} onChange={() => { setNine(Math.floor(Math.random() * 960)); setTwin(false); setFog(false); }} />Chess960</label>
      </div>{nine !== null && <div className="shuffled">
        <div className="shuffled-row" role="img" aria-label={`Back rank ${backRank(number)}`} dir="ltr">{[...backRank(number)].map((c, i) => <Piece key={`${number}${i}`} code={c} />)}</div>
        <div className="row"><button type="button" className="btn" onClick={() => setNine(Math.floor(Math.random() * 960))}><Shuffle size={18} />Shuffle</button><label className="shuffled-no">Number <input type="number" inputMode="numeric" min={0} max={959} value={nine} onChange={(e) => setNine(Math.max(0, Math.min(959, Math.floor(Number(e.target.value)) || 0)))} /></label></div>
        <small className="dim">The back rank is shuffled, so nobody knows the opening. To castle, tap your king and then your own rook. The king and the rook land where they do in ordinary chess.</small>
      </div>}</fieldset>}
      {nine === null && <label className="check"><input type="checkbox" checked={fog} onChange={(e) => setFog(e.target.checked)} />Fog of war</label>}
      {fog ? <small className="dim">You see only your own pieces and the squares they reach, and any piece that gives you check. The rules stay the same. The opponent sees the whole board.</small> :
      <label className="check"><input type="checkbox" checked={live} onChange={(e) => updateSettings({ live: e.target.checked })} />Rate my moves as I play</label>}
      {start && <p className="dim">The game starts from the position on your board.</p>}
      <button className="btn red big" onClick={() => begin({ level, side: side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side, fen: start, id: newId(), twin, fog, nine: nine ?? undefined })}>Start</button>
    </div>
  );
}

/** A floor of the tower, when the game belongs to the story. */
export interface Quest { foe: Foe; onWon: (stars: number) => void; onUp: () => void }

/** A position to win or to hold, out of the drills. */
export interface Exercise { task: Task; onDone: () => void; onNext?: () => void }

export function Match({ id, level = 0, side, fen: from, onNew, onAgain, quest, exercise, twin: asTwin, fog }: { id: string; level?: number; side: Side; fen?: string; onNew: () => void; onAgain: () => void; quest?: Quest; exercise?: Exercise; twin?: boolean; fog?: boolean }) {
  const [line, setLine] = useKept<string[]>(`match:${id}`, []);
  const g = useMemo(() => { const c = new Chess(from); line.forEach((s) => c.move(s)); return c; }, [from, line]);
  const fen = g.fen();
  const [resigned, setResigned] = useKept(`match:${id}:over`, false);
  const [error, setError] = useState('');
  const [hint, setHint] = useState<{ from: string; to: string } | null>(null);
  const [try_, setTry] = useState(0), { me } = useProgress(), [twin] = useState(() => (asTwin ? loadTwin(me) : null));
  /** The games of yours that the twin's moves came from. */
  const [knew, setKnew] = useKept<Record<string, string>>(`match:${id}:knew`, {});
  const foe = quest?.foe, L = foe ?? (asTwin ? TWIN : LEVELS[level]), task = exercise?.task, limit = foe?.last ?? task?.last;
  /** Taking back or asking for a hint costs a star in the story. */
  const [helped, setHelped] = useKept(`match:${id}:helped`, false);
  const { live: rates, music, sound } = useSettings(), live = rates && !fog, wanted = music && !fog;
  /** Ratings of your moves, by the moves that led to them, so that taking back keeps them right. */
  const [rated, setRated] = useKept<Record<string, ReviewedMove>>(`match:${id}:rated`, {});
  const known = useRef(rated);
  const history = useMemo(() => ({ moves: toMoves(g), over: g.isGameOver(), turn: g.turn() }), [g]);
  const mineCount = history.moves.filter((m) => m.side === side).length;
  const lasted = !!limit && mineCount >= limit && !g.isCheckmate();
  const over = history.over || resigned || lasted;
  const mine = history.turn === side;
  const last = history.moves[history.moves.length - 1];

  useEffect(() => {
    if (resigned || mine || lasted) return;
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
        const [r] = await Promise.all([ask(fen, { skill: L.skill, movetime: L.ms, multipv: twin ? 8 : foe ? 5 : L.slip ? 4 : 1 }, stop.signal), wait(live ? 150 : 450)]);
        if (stop.signal.aborted) return;
        // The two easiest levels sometimes pick a lesser move, but never walk into mate in one.
        const others = r.lines.filter((l) => l.mate === undefined || l.mate > 0);
        const own = twin && twinMove(fen, r.bestmove, r.lines, twin, Math.random);
        const move = own ? own.uci : foe ? choose(fen, r.bestmove, r.lines, foe, Math.random) : Math.random() < L.slip && others.length > 1 ? others[1 + Math.floor(Math.random() * (others.length - 1))].pv[0] : r.bestmove;
        const { san } = new Chess(fen).move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
        if (own?.from !== undefined) setKnew((k) => ({ ...k, [[...line, san].join(' ')]: own.from! }));
        play(cueFor(san)); setLine((l) => [...l, san]);
      } catch (e) { if (!stop.signal.aborted) setError(engineMessage(e)); }
    })();
    return () => stop.abort();
  }, [fen, history, line, resigned, side, live, mine, L, foe, twin, lasted, try_, setLine, setRated, setKnew]);

  // The engine's reply keeps the rating of your last move in view.
  const now = rated[line.join(' ')], yours = now ?? rated[line.slice(0, -1).join(' ')];
  const shown = history.moves.map((m) => { const r = rated[line.slice(0, m.ply).join(' ')]; return r ? { ...r, ply: m.ply } : m; });

  const sight = useMemo(() => (fog && !over ? seen(fen, side) : undefined), [fog, over, fen, side]);
  const from_ = twin ? knew[line.join(' ')] ?? knew[line.slice(0, -1).join(' ')] : undefined;
  const share = g.isCheckmate() ? (g.turn() === 'w' ? 0 : 100) : yours ? winOf(yours.evalAfter) : undefined;
  // The music follows your danger, how far the game has come, and a check.
  const danger = over || !wanted || !sound || !line.length ? null : Math.min(1, 0.1 + (100 - (share === undefined ? 50 : side === 'w' ? share : 100 - share)) / 130 + Math.min(line.length, 80) / 500 + (g.inCheck() ? 0.2 : 0));
  useEffect(() => { tension(danger); }, [danger]);
  useEffect(() => () => tension(null), []);

  const text = resigned ? 'You resigned' : lasted ? 'You held out' : g.isCheckmate() ? (g.turn() === side ? foe ? 'Checkmate. You lost' : twin ? 'Checkmate. Your twin won' : 'Checkmate. The engine won' : 'Checkmate. You won') : g.isStalemate() ? 'Draw by stalemate' : g.isThreefoldRepetition() ? 'Draw by repetition'
    : g.isInsufficientMaterial() ? 'Draw, not enough pieces to mate' : g.isDraw() ? 'Draw by the fifty-move rule' : mine ? (g.inCheck() ? 'You are in check' : 'Your move') : foe ? `${foe.name} is thinking…` : twin ? 'Your twin is thinking…' : 'The engine is thinking…';
  const outcome: Outcome = resigned ? 'loss' : lasted ? 'win' : g.isCheckmate() ? (g.turn() === side ? 'loss' : 'win') : 'draw';
  const mineRated = shown.filter((m): m is ReviewedMove => 'rating' in m);
  const accuracy = mineRated.length ? mineRated.reduce((a, m) => a + m.accuracy, 0) / mineRated.length : undefined;
  // A draw is not enough for the story, except where lasting was the task.
  const passed = !!foe && over && (outcome === 'win' || (!!foe.last && outcome === 'draw')), got = passed ? stars(helped, accuracy) : 0;
  const solved = !!task && over && (outcome === 'win' || (!!task.hold && outcome === 'draw')), done = exercise?.onDone;
  const noted = useRef(false);
  useEffect(() => { if (solved && !noted.current) { noted.current = true; done?.(); } if (!over) noted.current = false; }, [solved, over, done]);
  const told = useRef(false), won = quest?.onWon;
  useEffect(() => { if (passed && !told.current) { told.current = true; won?.(got); } if (!over) told.current = false; }, [passed, over, got, won]);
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
  const count = Math.ceil(history.moves.length / 2), played = `${count} ${count === 1 ? 'move' : 'moves'}`;
  const how = resigned ? `You resigned after ${played}.` : lasted ? `You lasted ${played} against ${L.name}.` : g.isCheckmate() ? `Checkmate after ${played} against ${L.name}.` : `${text.replace('Draw by', 'By').replace('Draw, not', 'Not')}, after ${played} against ${L.name}.`;

  const move = (a: string, b: string, promotion?: string) => {
    const { san } = new Chess(fen).move({ from: a, to: b, promotion });
    play(cueFor(san)); setHint(null); setLine((l) => [...l, san]);
  };
  const undo = () => { setHelped(true); setLine((l) => l.slice(0, mine && l.length > 1 ? -2 : -1)); setHint(null); setResigned(false); };
  const help = async () => {
    setHelped(true);
    try { const r = await ask(fen, { movetime: 500 }); setHint({ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4) }); }
    catch (e) { setError(engineMessage(e)); }
  };
  const review = () => {
    const g = new Chess(from); line.forEach((s) => g.move(s));
    g.setHeader('White', side === 'w' ? 'You' : foe ? foe.name : twin ? 'Your twin' : `Engine, ${L.name}`); g.setHeader('Black', side === 'b' ? 'You' : foe ? foe.name : twin ? 'Your twin' : `Engine, ${L.name}`);
    g.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.')); g.setHeader('Event', foe ? 'The Red Tower' : task ? task.name : fog ? 'In the fog' : twin ? 'Against your twin' : 'Game against the engine');
    if (resigned) g.setHeader('Result', side === 'w' ? '0-1' : '1-0');
    open(fromPgn(g.pgn()));
  };


  return (
    <div className="walk">
      <div className="stage" ref={stage}>
        <Board solid camera={!fog} sight={sight} mood={share} fen={fen} flipped={side === 'b'} movable={over ? null : mine ? side : null} onMove={move} last={last} badge={now ? { square: now.to, rating: now.rating } : null} arrows={hint ? [{ ...hint, kind: 'best' }] : []} label={foe || twin ? `Game against ${L.name}` : `Game against the engine, ${L.name}`} />
      </div>
      <div className="side">
        {foe && <blockquote className="foe" key={`${says(foe, history.moves, over ? (passed ? 'win' : 'loss') : undefined)}`}><i aria-hidden><Piece code={side === 'w' ? foe.piece : foe.piece.toUpperCase()} /></i><p><b>{foe.name}</b>{says(foe, history.moves, over ? (passed ? 'win' : 'loss') : undefined)}</p>{foe.last && !over && <small>{Math.min(mineCount, foe.last)}/{foe.last}</small>}</blockquote>}
        {task && <blockquote className="foe task" data-done={solved || undefined}><i aria-hidden>{solved ? <Check size={34} /> : task.hold ? <Shield size={32} /> : <Crown size={32} />}</i><p><b>{task.name}</b>{task.tip}</p>{limit && !over && <small>{Math.min(mineCount, limit)}/{limit}</small>}</blockquote>}
        <h1 className="status" role="status" data-out={over ? outcome : undefined}>{text}</h1>
        {twin && !over && history.moves.length > 1 && !fog && <p className="twin-says" key={line.length - (mine ? 0 : 1)}>{from_ === undefined ? 'You never had this position. It plays what you would like here.' : from_ ? `Your own move, from your game against ${from_}` : 'Your own move, from a game of yours'}</p>}
        {sight && <p className="dim">What you do not see is in the fog. The moves are shown when the game ends.</p>}
        {error && <p className="error" role="alert">{error} <button className="link" onClick={() => { setError(''); setTry((v) => v + 1); }}>Try again</button></p>}
        {live && history.moves.length > 0 && (
          <section className="coach live" data-tone={yours?.rating === 'brilliant' ? 'win' : undefined} aria-live="polite" key={yours ? `${yours.san}${yours.after}` : 'none'}>
            {yours ? <><header><Badge rating={yours.rating} size={44} /><div><h2>{RATING_LABEL[yours.rating]}</h2><small>Your move, {yours.san}</small></div></header><p>{yours.explanation}</p><small className="dim">Quick rating. The review afterwards looks deeper.</small></>
              : <p>Each move you play is rated here.</p>}
          </section>
        )}
        {over && <div className="row">{solved && exercise!.onNext && <button className="btn red big" onClick={exercise!.onNext}>Next<ArrowRight size={20} /></button>}{passed && <button className="btn red big" onClick={quest!.onUp}><ArrowUp size={20} />Up the stairs</button>}{history.moves.length > 0 && <button className={`btn big${passed || (solved && exercise!.onNext) ? '' : ' red'}`} onClick={review}>Review this game</button>}<button className="btn" onClick={onAgain}><RotateCcw size={18} />Play again</button></div>}
        <div className="row">
          {!over && !fog && <button className="btn" onClick={help} disabled={!mine}><Lightbulb size={18} />Hint</button>}
          <button className="btn" onClick={undo} disabled={history.moves.length < (side === 'w' ? 1 : 2) || (!mine && !over)}><Undo2 size={18} />Take back</button>
          {!over && <button className="btn" onClick={() => setResigned(true)} disabled={!history.moves.length}><Flag size={18} />Resign</button>}
          <button className="btn" onClick={onNew}>{foe ? (foe.id.startsWith('boss') ? 'Back' : 'Back to the tower') : task ? 'Back to the list' : 'New game'}</button>
        </div>
        {!over && <MicMove fen={fen} mine={mine} reply={!fog && last && last.side !== side ? last.san : undefined} onMove={move} />}
        {history.moves.length > 0 && !sight && <MoveList moves={shown} ply={history.moves.length} onPick={() => undefined} />}
      </div>
      {ending && over && <Finale mate={g.isCheckmate() ? last : undefined} outcome={outcome} how={how} fen={fen} side={side} flipped={side === 'b'} rated={mineRated} title={lasted ? 'You held out' : solved && outcome === 'draw' ? 'You held the draw' : undefined} over={() => stage.current?.querySelector('.board')?.getBoundingClientRect()} quest={foe && { says: says(foe, history.moves, passed ? 'win' : 'loss'), stars: got, onUp: passed ? quest!.onUp : undefined }} onReview={review} onAgain={onAgain} onClose={() => setEnding(false)} />}
    </div>
  );
}
