'use client';
import { Chess } from 'chess.js';
import { ArrowRight, Check, RotateCcw, Swords } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CLASSICS } from '@/core/classics';
import { masterPgn, MASTERS } from '@/core/masters';
import { bossOf, brilliants, convertTask, ENDINGS, FAMOUS, famousTask, fromMine, guessPoints, hardness, holdTask, knightMoves, knightTask, masterPoints, nextAsked, nextRating, nextSquare, onlies, TEST, FIRST, weekOf, type DrillData, type KnightTask, type Task } from '@/core/drills';
import { answers, queue, type Puzzle } from '@/core/puzzles';
import type { ReviewedMove, Side } from '@/core/types';
import { isArabic } from '@/i18n';
import { ask, engineMessage } from '@/lib/engine';
import { loadGames } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { cueFor, play } from '@/lib/sound';
import { oneMore, progress, rateMove, record, useBank, useDrills, useProgress } from '@/lib/train';
import { RATING_LABEL } from '@/ui/art';
import { Badge, Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { EvalBar } from '@/ui/Eval';
import { Solver } from '@/ui/Solver';
import { MiniBoard } from './MiniBoard';
import { Match } from './Play';
import { credit, Run, useToday } from './Train';

const cut = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const pgnOf = (id: string) => CLASSICS.find((c) => c.id === id)!.pgn;
const newId = () => Date.now().toString(36);

/* The list on the training page. */
interface Entry { to: string; big: string; name: string; what: string; best?: string }
const GROUPS: { name: string; items: Entry[] }[] = [
  { name: 'Judge like a master', items: [
    { to: 'test', big: '10', name: 'Find your level', what: 'Ten positions that adapt to you' },
    { to: 'brilliant', big: '!!', name: 'Where is the Brilliant?', what: 'A sacrifice is hidden in each position' },
    { to: 'steady', big: '1', name: 'Do not blunder', what: 'Every move loses, except one', best: 'steady' },
    { to: 'master', big: 'M', name: 'Guess the master’s move', what: 'Play through famous games', best: 'master' },
    { to: 'guess', big: '±', name: 'Guess the evaluation', what: 'Who is better, and by how much?', best: 'guess' },
  ] },
  { name: 'Play it to the end', items: [
    { to: 'boss', big: '7', name: 'The boss of the week', what: 'A new position every Monday' },
    { to: 'endings', big: '♔', name: 'Endings', what: 'Eleven that everyone needs' },
    { to: 'convert', big: '+', name: 'Win the won game', what: 'You are better. Now prove it' },
    { to: 'hold', big: '=', name: 'Save the lost game', what: 'You are worse. Do not give up' },
    { to: 'famous', big: '★', name: 'Famous positions', what: 'Take over where the masters stood' },
  ] },
  { name: 'The board in your head', items: [
    { to: 'squares', big: 'e4', name: 'Squares', what: 'Find them against the clock', best: 'squares' },
    { to: 'knight', big: '♘', name: 'The knight’s way', what: 'The fewest jumps to the target', best: 'knight' },
    { to: 'blind', big: '?', name: 'Blindfold', what: 'The pieces disappear, the puzzle stays' },
  ] },
];
const NAMES = GROUPS.flatMap((g) => g.items.map((i) => i.to));
export const isDrill = (what: string) => NAMES.includes(what.split('/')[0]);

export function DrillShelf() {
  const p = useProgress();
  const done = (kind: string) => Object.keys(p.drills).filter((k) => k.startsWith(`${kind}/`)).length;
  return <>{GROUPS.map((g) => (
    <section key={g.name} className="drill-group">
      <h2>{g.name}</h2>
      <ul className="legends">{g.items.map((i) => {
        const last = i.to === 'test' ? p.tests[p.tests.length - 1]?.rating : undefined, n = done(i.to);
        return <li key={i.to}><button onClick={() => go(`train/${i.to}`)}><time>{i.big}</time><b>{i.name}</b><span>{i.what}</span>{last ? <em>Last time: about {last}</em> : i.best && p.best[i.best] ? <em>Your best: {p.best[i.best]}</em> : n > 0 ? <em>{n} done</em> : null}</button></li>;
      })}</ul>
    </section>
  ))}</>;
}

export function DrillView({ what }: { what: string }) {
  const [kind, id] = what.split('/');
  if (kind === 'squares') return <Squares />;
  if (kind === 'knight') return <Knight />;
  if (kind === 'master') return id && MASTERS.some((c) => c.id === id) ? <Master id={id} /> : <Masters />;
  if (kind === 'endings') return <Tasks kind={kind} id={id} title="Endings" lead="The engine defends as well as it can. Most games are decided in one of these." all={ENDINGS} />;
  if (kind === 'famous') return <FamousTasks id={id} />;
  if (kind === 'blind' || kind === 'test') return <WithBank kind={kind} />;
  return <WithDrills kind={kind} id={id} />;
}
const Failed = ({ retry }: { retry: () => void }) => <div className="notice" role="alert"><h1>The puzzles did not load</h1><p>Check your connection and try again.</p><button className="btn red" onClick={retry}>Try again</button></div>;
const Setting = () => <div className="notice"><p>Setting up the puzzles…</p></div>;

function WithBank({ kind }: { kind: 'blind' | 'test' }) {
  const { all, failed, retry } = useBank();
  return failed ? <Failed retry={retry} /> : !all ? <Setting /> : kind === 'blind' ? <Blind all={all} /> : <Test all={all} />;
}
function WithDrills({ kind, id }: { kind: string; id?: string }) {
  const { all, failed, retry } = useDrills();
  if (failed) return <Failed retry={retry} />;
  if (!all) return <Setting />;
  if (kind === 'steady') return <Steady data={all} />;
  if (kind === 'brilliant') return <Brilliant data={all} />;
  if (kind === 'guess') return <Guess data={all} />;
  if (kind === 'boss') return <Boss data={all} />;
  return <Rescue kind={kind as 'convert' | 'hold'} id={id} data={all} />;
}
function Steady({ data }: { data: DrillData }) { const [all] = useState(() => onlies(data)); return <Run all={all} mode="steady" />; }

/** The order is settled when you arrive, so that solving one does not swap the one on the board. */
function useOrder(set: Puzzle[]) {
  const p = useProgress(), today = useToday();
  const [order] = useState(() => { const q = queue(set, p.memory, today); return q.length ? q : set; });
  const [i, setI] = useState(0);
  return { x: order[i % order.length], next: () => setI(i + 1), solved: set.filter((q) => p.memory[q.id]?.step).length };
}
function Brilliant({ data }: { data: DrillData }) {
  const [set] = useState(() => brilliants(data)), { x, next, solved } = useOrder(set);
  return <Solver key={x.id} puzzle={x} title="Where is the Brilliant?" note={`${solved} of ${set.length} solved`} onSolved={(r) => credit(x, r)} next={{ label: 'Next', go: next }} />;
}
function Blind({ all }: { all: Puzzle[] }) {
  const [set] = useState(() => all.filter((x) => (x.level ?? 3) < 3 && x.line.length <= 3)), { x, next } = useOrder(set);
  const pieces = x.fen.split(' ')[0].replace(/[^a-z]/gi, '').length;
  return <Solver key={x.id} puzzle={x} title="Blindfold" blind={Math.max(10, pieces)} onSolved={(r) => credit(x, r)} next={{ label: 'Next', go: next }} />;
}

/* Squares against the clock. */
const SPRINT = 30;
function Squares() {
  const p = useProgress();
  const [side, setSide] = useKept<Side>('squares:side', 'w');
  const [run, setRun] = useState<{ until: number; want: string; score: number; miss: number } | null>(null);
  const [end, setEnd] = useState<{ score: number; miss: number; best: boolean } | null>(null);
  const [clock, setClock] = useState(0), [flash, setFlash] = useState<{ sq: string; ok: boolean } | null>(null);
  const left = run ? Math.max(0, Math.ceil((run.until - clock) / 1000)) : SPRINT;
  useEffect(() => {
    if (!run) return;
    const t = setInterval(() => {
      const now = Date.now(); setClock(now);
      if (now >= run.until) { setEnd({ score: run.score, miss: run.miss, best: record('squares', run.score) }); setRun(null); play('end'); }
    }, 100);
    return () => clearInterval(t);
  }, [run]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 260); return () => clearTimeout(t); }, [flash]);
  const start = () => { const now = Date.now(); setClock(now); setEnd(null); setRun({ until: now + SPRINT * 1000, want: nextSquare('', Math.random), score: 0, miss: 0 }); };
  const tap = (sq: string) => {
    if (!run) return;
    const ok = sq === run.want; setFlash({ sq, ok }); play(ok ? 'move' : 'wrong');
    setRun(ok ? { ...run, score: run.score + 1, want: nextSquare(run.want, Math.random) } : { ...run, miss: run.miss + 1 });
  };
  return (
    <div className="walk puzzle drill">
      <div className="stage bare"><Board fen={new Chess().fen()} flipped={side === 'b'} onSquare={tap} label="Find the square" marks={flash ? { [flash.sq]: flash.ok ? 'var(--paper)' : 'var(--red)' } : {}}>
        {run && <b className="want" key={run.score} aria-hidden>{run.want}</b>}
      </Board></div>
      <div className="side">
        <div className="run" data-hurry={(!!run && left <= 5) || undefined}><b aria-label="Score">{run?.score ?? end?.score ?? 0}</b><time role="timer">0:{String(left).padStart(2, '0')}</time></div>
        <h1 className="status" role="status">{run ? <>Tap <span dir="ltr">{run.want}</span></> : end ? (end.best ? 'A new best' : 'Time is up') : 'Squares'}</h1>
        <p className="dim">{end && !run ? `${end.score} found, ${end.miss} wrong.` : 'Thirty seconds. A square is named, you tap it. The letters on the edge are gone.'}</p>
        {!run && <><div className="row"><button className="btn red big" onClick={start}>{end ? <><RotateCcw size={20} />Again</> : 'Start'}</button><a className="btn big" href="#/train">All puzzles</a></div>
          <div className="row"><button className="btn" aria-pressed={side === 'w'} onClick={() => setSide('w')}>Seen by White</button><button className="btn" aria-pressed={side === 'b'} onClick={() => setSide('b')}>Seen by Black</button></div>
          <p className="dim">Your best: {p.best.squares ?? 0}</p></>}
      </div>
    </div>
  );
}

/* The knight's way. */
const ROUNDS = 8;
function lone(sq: string) { return Array.from({ length: 8 }, (_, r) => (8 - r === Number(sq[1]) ? `${'abcdefgh'.indexOf(sq[0]) || ''}N${7 - 'abcdefgh'.indexOf(sq[0]) || ''}` : '8')).join('/') + ' w - - 0 1'; }
interface Ride { round: number; task: KnightTask; at: string; jumps: number; score: number; over: boolean; best: boolean }
function Knight() {
  const p = useProgress();
  const fresh = (): Ride => { const task = knightTask(0, Math.random); return { round: 0, task, at: task.from, jumps: 0, score: 0, over: false, best: false }; };
  const [r, set] = useKept<Ride | null>('knight', null);
  if (!r) return <div className="setup hub"><h1>The knight’s way</h1><p className="lead">Bring the knight to the white square in as few jumps as you can. Red squares are guarded, so it cannot land there.</p><div className="row"><button className="btn red big" onClick={() => set(fresh())}>Start</button><a className="btn big" href="#/train">All puzzles</a></div><p className="dim">Your best: {p.best.knight ?? 0}</p></div>;
  const there = r.at === r.task.to, points = there ? Math.max(1, 3 - (r.jumps - r.task.least)) : 0;
  const tap = (sq: string) => {
    if (there || r.over) return;
    if (!knightMoves(r.at).includes(sq) || r.task.shut.includes(sq)) { play('wrong'); return; }
    const jumps = r.jumps + 1, end = sq === r.task.to; play(end ? 'right' : 'move');
    set({ ...r, at: sq, jumps, score: r.score + (end ? Math.max(1, 3 - (jumps - r.task.least)) : 0) });
  };
  const next = () => {
    if (r.round + 1 >= ROUNDS) { set({ ...r, over: true, best: record('knight', r.score) }); play('end'); return; }
    const task = knightTask(r.round + 1, Math.random); set({ ...r, round: r.round + 1, task, at: task.from, jumps: 0 });
  };
  const marks = { ...Object.fromEntries(r.task.shut.map((s) => [s, 'var(--red)'])), ...(there ? {} : { [r.task.to]: 'var(--paper)' }) };
  return (
    <div className="walk puzzle drill">
      <div className="stage target"><Board fen={lone(r.at)} onSquare={tap} marks={marks} label="Move the knight" /></div>
      <div className="side">
        <div className="run"><b aria-label="Score">{r.score}</b><span className="lives">{Math.min(r.round + 1, ROUNDS)}/{ROUNDS}</span></div>
        <h1 className="status" role="status">{r.over ? (r.best ? 'A new best' : 'All eight done') : there ? (r.jumps === r.task.least ? 'The shortest way' : `It takes ${r.task.least} jumps`) : <>Bring the knight to <span dir="ltr">{r.task.to}</span></>}</h1>
        <p className="dim">{r.over ? `${r.score} of ${ROUNDS * 3} points.` : there ? `You needed ${r.jumps} jumps. ${points} of 3 points.` : `Jumps so far: ${r.jumps}`}</p>
        <div className="row">{r.over ? <button className="btn red big" onClick={() => set(fresh())}><RotateCcw size={20} />Again</button> : there ? <button className="btn red big" onClick={next}>{r.round + 1 >= ROUNDS ? 'Finish' : 'Next'}<ArrowRight size={20} /></button> : <button className="btn" onClick={() => set({ ...r, at: r.task.from, jumps: 0 })}><RotateCcw size={18} />From the start</button>}<a className="btn" href="#/train">All puzzles</a></div>
      </div>
    </div>
  );
}

/* Guess the evaluation. */
const GUESSES = 5, TOP = 8;
const pawns = (v: number) => (v === 0 ? '0.0' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`);
interface Guessing { fens: string[]; i: number; value: number; score: number; real?: number; mate?: boolean; over: boolean; best: boolean }
function Guess({ data }: { data: DrillData }) {
  const p = useProgress();
  const [g, set] = useKept<Guessing | null>('guess', null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const start = () => {
    const calm = CLASSICS.flatMap((c) => { const h = new Chess(); h.loadPgn(c.pgn); return h.history({ verbose: true }).filter((_, i) => i > 9).map((m) => m.before); });
    const own = loadGames().slice(0, 12).flatMap((x) => x.review?.moves.filter((m) => m.ply > 11).map((m) => m.before) ?? []);
    const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)], rest = [...data.convert, ...data.hold, ...data.only.map((x) => x.fen)];
    const fens: string[] = [];
    while (fens.length < GUESSES) { const f = pick([calm, own.length ? own : rest, rest][fens.length % 3]); if (!fens.includes(f)) fens.push(f); }
    setError(''); set({ fens, i: 0, value: 0, score: 0, over: false, best: false });
  };
  if (!g) return <div className="setup hub"><h1>Guess the evaluation</h1><p className="lead">Five positions. Say who is better and by how many pawns, then see what the engine thinks. A close guess brings up to 100 points.</p><div className="row"><button className="btn red big" onClick={start}>Start</button><a className="btn big" href="#/train">All puzzles</a></div><p className="dim">Your best: {p.best.guess ?? 0}</p></div>;
  const fen = g.fens[g.i], known = g.real !== undefined, points = known ? guessPoints(g.value, g.real!) : 0;
  const check = async () => {
    setBusy(true); setError('');
    try {
      const { lines: [a] } = await ask(fen, { nodes: 400_000 }), s = fen.split(' ')[1] === 'w' ? 1 : -1;
      const real = a.mate !== undefined ? s * Math.sign(a.mate) * TOP : Math.max(-TOP, Math.min(TOP, (s * (a.cp ?? 0)) / 100)), won = guessPoints(g.value, real);
      play(won >= 70 ? 'right' : won < 30 ? 'wrong' : 'move'); set({ ...g, real, mate: a.mate !== undefined, score: g.score + won });
    } catch (e) { setError(engineMessage(e)); }
    setBusy(false);
  };
  const next = () => { if (g.i + 1 >= GUESSES) { set({ ...g, over: true, best: record('guess', g.score) }); play('end'); } else set({ ...g, i: g.i + 1, value: 0, real: undefined }); };
  const says = g.value === 0 ? 'Even' : `${g.value > 0 ? 'White' : 'Black'} is better by ${Math.abs(g.value).toFixed(1)}`;
  return (
    <div className="walk puzzle drill">
      <div className="stage"><div className="boardwrap"><EvalBar score={{ cp: (known ? g.real! : g.value) * 100 }} /><Board fen={fen} label={`Position ${g.i + 1}`} /></div></div>
      <div className="side">
        <div className="run"><b aria-label="Score">{g.score}</b><span className="lives">{g.i + 1}/{GUESSES}</span></div>
        <h1 className="status" role="status">{g.over ? (g.best ? 'A new best' : 'All five done') : known ? <>{points} points</> : says}</h1>
        {g.over ? <p className="dim">{`${g.score} of ${GUESSES * 100} points.`}</p> : known ? (
          <dl className="guessed"><div><dt>Your guess</dt><dd dir="ltr">{pawns(g.value)}</dd></div><div><dt>The engine</dt><dd dir="ltr">{g.mate ? (g.real! > 0 ? '+#' : '−#') : pawns(g.real!)}</dd></div></dl>
        ) : <label className="slide"><input type="range" dir="ltr" min={-TOP} max={TOP} step={0.5} value={g.value} disabled={busy} aria-valuetext={says} onChange={(e) => set({ ...g, value: Number(e.target.value) })} /><span dir="ltr"><small>Black</small><b>{pawns(g.value)}</b><small>White</small></span></label>}
        {!known && !g.over && <p className="dim">{fen.split(' ')[1] === 'w' ? 'White to move' : 'Black to move'}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">{g.over ? <button className="btn red big" onClick={start}><RotateCcw size={20} />Again</button> : known ? <button className="btn red big" onClick={next}>{g.i + 1 >= GUESSES ? 'Finish' : 'Next'}<ArrowRight size={20} /></button> : <button className="btn red big" disabled={busy} onClick={check}>{busy ? 'The engine is thinking…' : 'That is my guess'}</button>}
          {(known || g.over) && <a className="btn" href={`#/board/${encodeURIComponent(fen)}`}>On the board</a>}<a className="btn" href="#/train">All puzzles</a></div>
      </div>
    </div>
  );
}

/* Guess the master's move. */
function Masters() {
  const p = useProgress();
  return (
    <div className="setup hub">
      <h1>Guess the master’s move</h1><p className="lead">You sit in the winner’s chair of a famous game. Find each move. The same move brings 3 points, one as good brings 2, and a decent one 1.</p>
      <ul className="legends">{MASTERS.map((c) => <li key={c.id}><button onClick={() => go(`train/master/${c.id}`)}><time>{c.year}</time><b>{c.title}</b><span><bdi>{c.white}</bdi> – <bdi>{c.black}</bdi></span>{p.best[`master:${c.id}`] !== undefined && <em>Your best: {p.best[`master:${c.id}`]}%</em>}</button></li>)}</ul>
      <a className="btn" href="#/train">All puzzles</a>
    </div>
  );
}
interface Sitting { ply: number; score: number; asked: number; said: { uci: string; san: string; fen: string; points: number; move: ReviewedMove } | null; over: boolean; best: boolean }
function Master({ id }: { id: string }) {
  const c = MASTERS.find((x) => x.id === id)!;
  const { game, side } = useMemo(() => { const g = new Chess(); g.loadPgn(masterPgn(c)); return { game: g.history({ verbose: true }), side: (g.getHeaders().Result === '1-0' ? 'w' : 'b') as Side }; }, [c]);
  const first = (game.length < 30 ? 6 : 12) + (side === 'w' ? 0 : 1);
  const FRESH: Sitting = { ply: first, score: 0, asked: 0, said: null, over: false, best: false };
  const [s, set] = useKept<Sitting>(`master:${id}`, FRESH);
  const [tried, setTried] = useState<{ uci: string; fen: string } | null>(null), [error, setError] = useState('');
  const m = game[s.ply], before = game[s.ply - 1], who = side === 'w' ? c.white : c.black;
  const last = Math.floor((game.length - 1 - s.ply) / 2) <= 0;
  const guess = async (from: string, to: string, promotion?: string) => {
    const g = new Chess(m.before), mine = g.move({ from, to, promotion }); play(cueFor(mine.san)); setError(''); setTried({ uci: mine.lan, fen: mine.after });
    try {
      const move = await rateMove(m.before, mine.lan, { fen: before.before, uci: before.lan }), points = masterPoints(mine.lan === m.lan, move.loss);
      play(points >= 2 ? 'right' : points ? 'move' : 'wrong');
      set((v) => ({ ...v, score: v.score + points, asked: v.asked + 1, said: { uci: mine.lan, san: mine.san, fen: mine.after, points, move } }));
    } catch (e) { setError(engineMessage(e)); }
    setTried(null);
  };
  const next = () => {
    if (last) { const pc = Math.round((s.score / (s.asked * 3)) * 100); record('master', pc); set({ ...s, over: true, best: record(`master:${id}`, pc) }); play('end'); return; }
    play(cueFor(m.san)); set({ ...s, ply: s.ply + 2, said: null });
  };
  const same = s.said?.uci === m.lan, now = s.said ?? tried;
  return (
    <div className="walk puzzle">
      <div className="stage"><Board fen={s.over ? game[game.length - 1].after : now ? now.fen : m.before} flipped={side === 'b'} movable={now || s.over ? null : side} onMove={guess} last={s.over ? game[game.length - 1] : now ? cut(now.uci) : before}
        badge={s.said && !s.over ? { square: s.said.uci.slice(2, 4), rating: s.said.move.rating } : null} arrows={s.said && !same && !s.over ? [{ from: m.from, to: m.to, kind: 'play' }] : []} label={`${c.title}, ${side === 'w' ? 'White' : 'Black'} to move`} /></div>
      <div className="side">
        <h1 className="status">{c.title}</h1><p className="dim"><><bdi>{c.white}</bdi> – <bdi>{c.black}</bdi></>, {c.year}</p>
        <div className="run"><b aria-label="Score">{s.score}</b><span className="lives">{s.over ? `${Math.round((s.score / (s.asked * 3)) * 100)}%` : `${Math.floor(s.ply / 2) + 1}/${Math.ceil(game.length / 2)}`}</span></div>
        <article className="coach" data-tone={same || s.over ? 'win' : undefined} aria-live="polite">
          <header>{s.said && !s.over ? <Badge rating={s.said.move.rating} size={44} /> : <i className="mini-man" aria-hidden><Piece code={side === 'w' ? 'K' : 'k'} /></i>}
            <div><h2>{s.over ? (s.best ? 'A new best' : 'The game is over') : s.said ? (same ? 'The same move' : <>In the game: <span dir="ltr">{m.san}</span></>) : now ? 'Checking your move…' : side === 'w' ? 'White to move' : 'Black to move'}</h2>
              {s.said && !s.over ? <small>{RATING_LABEL[s.said.move.rating]}, {s.said.san}</small> : null}</div></header>
          <p>{s.over ? `${s.score} of ${s.asked * 3} points.` : s.said ? s.said.move.explanation : now ? 'One moment.' : `What did ${who} play here?`}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            {s.said && !s.over && <button className="btn red" onClick={next}>{last ? 'Finish' : 'Next'}<ArrowRight size={16} /></button>}
            {s.over && <button className="btn red" onClick={() => set(FRESH)}><RotateCcw size={16} />Again</button>}
            <a className="btn" href="#/train/master">More games</a>
          </div>
        </article>
      </div>
    </div>
  );
}

/* Positions to play out: endings, famous ones, won and lost ones. */
function Tasks({ kind, id, title, lead, all, note }: { kind: string; id?: string; title: string; lead: string; all: Task[]; note?: (t: Task, i: number) => string | undefined }) {
  const { drills } = useProgress(), i = all.findIndex((t) => t.id === id), t = all[i];
  const [round, setRound] = useKept(`${kind}:${id ?? ''}`, 'a');
  const done = useCallback(() => progress((p) => ({ drills: { ...p.drills, [`${kind}/${id}`]: 1 } })), [kind, id]);
  if (t) return <Match key={`${t.id}${round}`} id={`${kind}-${t.id}-${round}`} level={5} side={t.side} fen={t.fen} onNew={() => go(`train/${kind}`)} onAgain={() => setRound(newId())}
    exercise={{ task: t, onDone: done, onNext: all[i + 1] ? () => go(`train/${kind}/${all[i + 1].id}`) : undefined }} />;
  const n = all.filter((x) => drills[`${kind}/${x.id}`]).length;
  return (
    <div className="setup hub">
      <h1>{title}</h1><p className="lead">{lead}</p><p className="dim">{`${n} of ${all.length} done`}</p>
      <ul className="tasks">{all.map((x, k) => (
        <li key={x.id}><button data-done={drills[`${kind}/${x.id}`] || undefined} onClick={() => go(`train/${kind}/${x.id}`)}><MiniBoard fen={x.fen} flipped={x.side === 'b'} /><span><b>{x.id.startsWith('me') || /^\d/.test(x.id) ? <>{k + 1}</> : x.name}</b><small>{note ? note(x, k) : x.hold ? 'Hold the draw' : 'Win it'}</small></span>{drills[`${kind}/${x.id}`] ? <Check size={22} aria-label="Done" /> : null}</button></li>
      ))}</ul>
      <a className="btn" href="#/train">All puzzles</a>
    </div>
  );
}
function FamousTasks({ id }: { id?: string }) {
  const all = useMemo(() => FAMOUS.map((f) => famousTask(f, pgnOf)), []);
  return <Tasks kind="famous" id={id} title="Famous positions" lead="Sit down where a master once sat, and play on against the engine." all={all} note={(_, i) => FAMOUS[i].who} />;
}
function Rescue({ kind, id, data }: { kind: 'convert' | 'hold'; id?: string; data: DrillData }) {
  const { me } = useProgress(), make = kind === 'convert' ? convertTask : holdTask;
  const [mine] = useState(() => fromMine(loadGames(), ['You', ...me])[kind].slice(0, 6));
  const all = useMemo(() => [...mine.map((f, i) => make(f, `me-${i}-${f.split(' ')[0].length}`)), ...data[kind].map((f, i) => make(f, String(i + 1)))], [mine, data, kind, make]);
  return <Tasks kind={kind} id={id} title={kind === 'convert' ? 'Win the won game' : 'Save the lost game'} lead={kind === 'convert' ? 'You are clearly better in each of these. The engine will not help you, so bring the point home.' : 'You are clearly worse in each of these. Hold on for 25 moves, or do better.'} all={all} note={(t) => (t.id.startsWith('me') ? 'From your own game' : t.side === 'w' ? 'You are White' : 'You are Black')} />;
}

function Boss({ data }: { data: DrillData }) {
  const p = useProgress(), week = weekOf(useToday()), foe = bossOf(week, data.convert), key = `boss/${week}`;
  const [round, setRound] = useKept<string>(`boss:${week}`, ''), beaten = Object.keys(p.drills).filter((k) => k.startsWith('boss/')).length;
  const date = new Date(((week + 1) * 7 - 3) * 864e5).toLocaleDateString(isArabic() ? 'ar-IQ-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  if (!round) return (
    <div className="scene">
      <div className="scene-foe" aria-hidden><Piece code={foe.side === 'w' ? foe.piece : foe.piece.toUpperCase()} /></div>
      <div className="scene-text"><small>The boss of the week</small><h1>{foe.name}</h1><h2>{p.drills[key] ? 'Beaten this week' : 'Undefeated this week'}</h2><p>{foe.rule}</p><p className="dim">{beaten === 1 ? '1 boss beaten so far.' : `${beaten} bosses beaten so far.`}</p><p className="dim">{`The next one comes on ${date}.`}</p>
        <div className="row"><button className="btn red big" onClick={() => setRound(newId())}><Swords size={20} />Sit down</button><a className="btn big" href="#/train">All puzzles</a></div></div>
    </div>
  );
  return <Match key={round} id={`boss-${week}-${round}`} side={foe.side} fen={foe.fen} onNew={() => setRound('')} onAgain={() => setRound(newId())}
    quest={{ foe, onWon: (s) => progress((q) => ({ drills: { ...q.drills, [key]: Math.max(q.drills[key] ?? 0, s) } })), onUp: () => setRound('') }} />;
}

/* The placement test. */
interface Testing { used: string[]; right: boolean[]; rating: number; over: boolean }
function Test({ all }: { all: Puzzle[] }) {
  const p = useProgress(), today = useToday();
  const [t, set] = useKept<Testing | null>('test', null);
  const start = () => set({ used: [nextAsked(all, [], FIRST, Math.random).id], right: [], rating: FIRST, over: false });
  const old = p.tests[p.tests.length - 1];
  if (!t) return <div className="setup hub"><h1>Find your level</h1><p className="lead">Ten positions, one try each, no hints. Each answer decides how hard the next one is.</p><div className="row"><button className="btn red big" onClick={start}>Start</button><a className="btn big" href="#/train">All puzzles</a></div>{old && <p className="dim">Last time: about {old.rating}</p>}</div>;
  const n = t.right.length, x = all.find((q) => q.id === t.used[n]);
  const end = (ok: boolean) => {
    const asked = x!, rating = nextRating(t.rating, hardness({ level: asked.level!, line: asked.line }), ok, n), right = [...t.right, ok], over = right.length >= TEST;
    if (ok) progress(oneMore);
    if (over) { const r = Math.round(rating / 50) * 50; progress((q) => ({ tests: [...q.tests.slice(-19), { day: today, rating: r }] })); play('end'); set({ ...t, right, rating: r, over }); }
    else set({ used: [...t.used, nextAsked(all, t.used, rating, Math.random).id], right, rating, over });
  };
  if (t.over || !x) {
    const missed = t.used.map((id) => all.find((q) => q.id === id)).filter((q, i): q is Puzzle => !!q && !t.right[i]), before = p.tests[p.tests.length - 2];
    return (
      <div className="setup hub">
        <h1>Your level</h1><p className="score-big" data-best><b>{t.rating}</b><span>{`${t.right.filter(Boolean).length} of ${TEST} right`}</span></p>
        <p className="lead">A rough estimate from ten positions. It measures how well you see tactics, not the whole of your chess.{before && t.rating !== before.rating ? <span> {t.rating > before.rating ? `That is ${t.rating - before.rating} more than last time.` : `That is ${before.rating - t.rating} less than last time.`}</span> : null}</p>
        {missed.length > 0 && <><h2>The ones you missed</h2><ul className="tasks">{missed.map((q) => <li key={q.id}><a href={`#/train/friend/${encodeURIComponent(q.fen)}/${q.line[0]}`}><MiniBoard fen={q.fen} flipped={q.side === 'b'} /><span><b>Try it again</b><small>{['Easy', 'Medium', 'Hard'][(q.level ?? 2) - 1]}</small></span></a></li>)}</ul></>}
        <div className="row"><button className="btn red big" onClick={start}><RotateCcw size={20} />Again</button><a className="btn big" href="#/train">All puzzles</a></div>
      </div>
    );
  }
  return <Attempt key={x.id} puzzle={x} onEnd={end}><div className="dots" aria-label={`Position ${n + 1} of ${TEST}`}>{Array.from({ length: TEST }, (_, i) => <i key={i} data-is={i < n ? 'past' : i === n ? 'now' : undefined} />)}</div></Attempt>;
}
/** One puzzle, one try. It does not say whether the answer was right. */
function Attempt({ puzzle: x, onEnd, children }: { puzzle: Puzzle; onEnd: (ok: boolean) => void; children: React.ReactNode }) {
  const [line, setLine] = useState<string[]>([]), [shut, setShut] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const g = new Chess(x.fen); line.forEach((u) => g.move(cut(u)));
  const latest = line[line.length - 1] ?? x.lead?.uci, fen = g.fen();
  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen), m = c.move({ from, to, promotion }), at = line.length, ok = answers(x, fen, m.lan, at); play(cueFor(m.san));
    setLine([...line, m.lan]); setShut(true);
    const on = ok && !c.isCheckmate() && at + 1 < x.line.length;
    timer.current = setTimeout(() => { if (on) { setLine([...line, m.lan, x.line[at + 1]]); setShut(false); play('move'); } else onEnd(ok); }, 550);
  };
  return (
    <div className="walk puzzle">
      <div className="stage"><Board fen={fen} flipped={x.side === 'b'} movable={shut ? null : x.side} onMove={onMove} last={latest ? cut(latest) : null} label={`Puzzle, ${x.side === 'w' ? 'White' : 'Black'} to move`} /></div>
      <div className="side"><h1 className="status" role="status">{x.side === 'w' ? 'White to move' : 'Black to move'}</h1>{children}<p className="dim">Find the best move. You have one try.</p><div className="row"><button className="btn" disabled={shut} onClick={() => onEnd(false)}>I do not know</button></div></div>
    </div>
  );
}
