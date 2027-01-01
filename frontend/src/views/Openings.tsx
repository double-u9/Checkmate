'use client';
import { Ways } from '@/ui/Ways';
import { Chess } from 'chess.js';
import { ArrowRight, Check, Plus, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { learned, remember } from '@/core/puzzles';
import { alsoGood, habits, lineKey, REPERTOIRES, suited, tree, walk, yours, type Branch, type Line, type Repertoire, type Taste } from '@/core/repertoire';
import { strayed } from '@/core/strayed';
import type { Side } from '@/core/types';
import { useKept } from '@/lib/keep';
import { myGames } from '@/lib/mygames';
import { go } from '@/lib/route';
import { cueFor, play } from '@/lib/sound';
import { progress, useProgress, type Progress } from '@/lib/train';
import { Board } from '@/ui/Board';
import { MiniBoard } from './MiniBoard';
import { useToday } from './Train';

const ownOf = (p: Progress, side: Side): Repertoire | null => { const lines = (p.own ?? []).filter((l) => l.side === side); return lines.length ? { id: `own-${side}`, name: side === 'w' ? 'Your own lines, White' : 'Your own lines, Black', side, taste: { attack: 0, calm: 0, simple: 0 }, idea: 'Lines that you put in yourself.', lines } : null; };
const every = (p: Progress): Repertoire[] => [...REPERTOIRES, ownOf(p, 'w'), ownOf(p, 'b')].filter((r): r is Repertoire => !!r);
interface Job { rep: Repertoire; n: number }
/** The lines that are due again, the longest waiting first. */
export function dueLines(p: Progress, today: number): Job[] {
  return every(p).flatMap((rep) => rep.lines.map((l, n) => ({ rep, n, m: p.memory[lineKey(rep.id, l.moves)] }))).filter((x) => x.m && !learned(x.m) && x.m.due <= today).sort((a, b) => a.m!.due - b.m!.due);
}
const final = (r: Repertoire) => walk(r.lines[0].moves)[Math.min(6, r.lines[0].moves.length)].fen;
const known = (p: Progress, r: Repertoire) => r.lines.filter((l) => p.memory[lineKey(r.id, l.moves)]?.step).length;

export function OpeningsView({ what }: { what?: string }) {
  const p = useProgress(), today = useToday(), [id, n] = (what ?? '').split('/');
  if (id === 'due') return <Due key="due" />;
  if (id === 'new') return <Builder />;
  const rep = every(p).find((r) => r.id === id);
  if (rep && n !== undefined && rep.lines[Number(n)]) return <Drill key={what} job={{ rep, n: Number(n) }} onNext={() => { const next = rep.lines.findIndex((l, i) => i > Number(n) && !p.memory[lineKey(rep.id, l.moves)]?.step); go(next < 0 ? `openings/${rep.id}` : `openings/${rep.id}/${next}`); }} onLeave={() => go(`openings/${rep.id}`)} />;
  if (rep) return <One rep={rep} key={rep.id} />;
  return <Hub due={dueLines(p, today).length} />;
}

/* The coach: which openings suit you. */
const ASK: { q: string; a: [string, Taste][] }[] = [
  { q: 'Which win do you enjoy most?', a: [['Mate against the king', 'attack'], ['Squeezing until nothing moves', 'calm'], ['The one with a clear plan', 'simple']] },
  { q: 'How much do you want to learn by heart?', a: [['A lot, if it pays off', 'attack'], ['Ideas more than moves', 'calm'], ['As little as I can', 'simple']] },
];
const WHY: Record<Taste, string> = { attack: 'Because you like to attack.', calm: 'Because you like to build up slowly.', simple: 'Because you like a plan that stays the same.' };

function Coach() {
  const p = useProgress(), [games] = useState(() => myGames(p.me).filter((g) => g.fromStart)), [h] = useState(() => habits(games));
  const [said, setSaid] = useKept<(Taste | null)[]>('openings:said', ASK.map(() => null));
  const taste = { attack: 0, calm: 0, simple: 0 }; said.forEach((t) => { if (t) taste[t]++; });
  if (h.games >= 3) (Object.keys(taste) as Taste[]).forEach((t) => { taste[t] += h.taste[t]; });
  const ready = said.every(Boolean) || h.games >= 3, picks = ready ? suited(taste) : [];
  const reason = (r: Repertoire) => WHY[(Object.keys(taste) as Taste[]).sort((a, b) => taste[b] * r.taste[b] - taste[a] * r.taste[a])[0]];
  return (
    <section className="tutor">
      <h2>Which openings suit you?</h2>
      {h.games >= 3 && <p>{`From ${h.games} games of yours: ${h.sharp} of every 100 moves take or give check, and a game lasts ${h.long} moves.`}</p>}
      {ASK.map((x, i) => <fieldset key={x.q}><legend>{x.q}</legend><div className="row">{x.a.map(([text, t]) => <button type="button" key={t} className="btn" aria-pressed={said[i] === t} onClick={() => setSaid(said.map((v, k) => (k === i ? t : v)))}>{text}</button>)}</div></fieldset>)}
      {ready && <ul className="picks" aria-live="polite">{picks.map((r) => { const own = games.filter((g) => g.side === r.side && r.lines.some((l) => l.moves.slice(0, 4).every((m, i) => g.moves[i] === m))); return (
        <li key={r.id}><a href={`#/openings/${r.id}`}><MiniBoard fen={final(r)} flipped={r.side === 'b'} /><span><small>{r.side === 'w' ? 'With White' : r.against === 'e4' ? 'With Black against e4' : 'With Black against d4'}</small><b>{r.name}</b><em>{reason(r)}</em>{own.length > 0 && <em>{`You have played it before: ${own.length}.`}</em>}</span></a></li>); })}</ul>}
    </section>
  );
}

function Hub({ due }: { due: number }) {
  const p = useProgress(), all = every(p);
  const shelf = (title: string, list: Repertoire[]) => list.length > 0 && (
    <section className="drill-group"><h2>{title}</h2><ul className="legends open-list">{list.map((r) => <li key={r.id}><button onClick={() => go(`openings/${r.id}`)}><MiniBoard fen={final(r)} flipped={r.side === 'b'} /><b>{r.name}</b><span>{r.idea}</span><em>{`${known(p, r)} of ${r.lines.length} lines learned`}</em></button></li>)}</ul></section>
  );
  return (
    <div className="setup hub">
      <Ways of="learn" now="openings" /><h1>Openings</h1><p className="lead">Learn a line by playing it. It comes back after a day, then three, then a week, until it stays.</p>
      {due > 0 && <a className="btn red big" href="#/openings/due"><RotateCcw size={20} />{due === 1 ? 'Repeat 1 line now' : `Repeat ${due} lines now`}</a>}
      <Coach />
      {shelf('With White', all.filter((r) => r.side === 'w' && !r.id.startsWith('own')))}
      {shelf('With Black against e4', all.filter((r) => r.against === 'e4'))}
      {shelf('With Black against d4', all.filter((r) => r.against === 'd4'))}
      {shelf('Your own', all.filter((r) => r.id.startsWith('own')))}
      <div className="row"><a className="btn" href="#/openings/new"><Plus size={18} />Put in a line of your own</a><a className="btn" href="#/train">All puzzles</a></div>
    </div>
  );
}

/** A tree in which a road without a fork is one row. */
function Fork({ list, at, onPick, depth = 0 }: { list: Branch[]; at: string; onPick: (path: string[]) => void; depth?: number; }) {
  const row = (b: Branch, before: string[]): React.ReactNode => {
    const run = [b]; while (run[run.length - 1].next.length === 1) run.push(run[run.length - 1].next[0]);
    const end = run[run.length - 1];
    return (
      <li key={b.san}><span className="run-of" dir="ltr">{run.map((x, i) => { const path = [...before, ...run.slice(0, i + 1).map((y) => y.san)]; return <button key={i} aria-current={path.join(' ') === at || undefined} onClick={() => onPick(path)}>{x.ply % 2 ? `${(x.ply + 1) / 2}. ` : i === 0 ? `${x.ply / 2}... ` : ''}{x.san}</button>; })}</span>
        {end.next.length > 0 && <ul>{end.next.map((x) => row(x, [...before, ...run.map((y) => y.san)]))}</ul>}</li>
    );
  };
  return <ul className="tree" data-depth={depth}>{list.map((b) => row(b, []))}</ul>;
}

function One({ rep }: { rep: Repertoire }) {
  const p = useProgress(), today = useToday(), [path, setPath] = useState<string[]>(rep.lines[0].moves.slice(0, 5));
  const steps = useMemo(() => walk(path), [path]), s = steps[steps.length - 1];
  const [left] = useState(() => myGames(p.me).filter((g) => g.fromStart).map((g) => ({ g, s: strayed(rep, g.moves, g.side) })).filter((x) => x.s).slice(0, 3)), [sure, setSure] = useState(-1);
  const state = (l: Line) => { const m = p.memory[lineKey(rep.id, l.moves)]; return !m ? 'New' : learned(m) ? 'Learned for good' : m.due <= today ? 'Waiting for you' : m.due - today === 1 ? 'Comes back tomorrow' : `Comes back in ${m.due - today} days`; };
  const drop = (n: number) => { const l = rep.lines[n]; if (sure !== n) return setSure(n); setSure(-1); progress((o) => ({ own: (o.own ?? []).filter((x) => !(x.side === rep.side && x.moves.join() === l.moves.join())) })); if (rep.lines.length === 1) go('openings'); };
  return (
    <div className="walk opening-one">
      <div className="stage"><Board fen={s.fen} last={s.from ? s : null} flipped={rep.side === 'b'} label={rep.name} /></div>
      <div className="side">
        <article className="coach"><h1 className="status">{rep.name}</h1><p>{rep.idea}</p></article>
        <ul className="lines-of">{rep.lines.map((l, n) => { const m = p.memory[lineKey(rep.id, l.moves)]; return <li key={n} data-known={m?.step ? '' : undefined}><button onClick={() => go(`openings/${rep.id}/${n}`)}><span><b>{l.name}</b><small>{state(l)}</small></span><i aria-hidden>{[1, 2, 3, 4, 5].map((k) => <u key={k} data-on={(m?.step ?? 0) >= k || undefined} />)}</i><ArrowRight size={18} aria-hidden /></button>{rep.id.startsWith('own') && <button className="btn" aria-label="Delete this line" data-sure={sure === n || undefined} onClick={() => drop(n)}><Trash2 size={18} />{sure === n && 'Delete it?'}</button>}</li>; })}</ul>
        <section><h2>The whole tree</h2><Fork list={tree(rep.lines)} at={path.join(' ')} onPick={(x) => { setPath(x); play(cueFor(x[x.length - 1])); }} /></section>
        {left.length > 0 && <section className="left-of"><h2>Where your games left it</h2><ul>{left.map(({ g, s }) => <li key={g.id}><button onClick={() => { setPath([...s!.line, s!.right]); window.scrollTo({ top: 0 }); }}><b><bdi>{g.against}</bdi></b><span>{`Move ${Math.floor(s!.at / 2) + 1}: you played ${s!.played}, the line has ${s!.right}.`}</span></button></li>)}</ul></section>}
        <div className="row"><a className="btn" href="#/openings">All openings</a></div>
      </div>
    </div>
  );
}

function Due() {
  const p = useProgress(), today = useToday(), [jobs] = useState(() => dueLines(p, today)), [at, setAt] = useState(0);
  if (!jobs[at]) return <div className="notice"><h1>{jobs.length ? 'Everything repeated' : 'Nothing is waiting'}</h1><p>The lines come back when it is time.</p><a className="btn red" href="#/openings">All openings</a></div>;
  return <Drill key={at} job={jobs[at]} count={jobs.length > 1 ? `${at + 1} / ${jobs.length}` : undefined} onNext={() => setAt(at + 1)} onLeave={() => go('openings')} />;
}

interface Round { at: number; /** Shown first, then asked. */ show: boolean; wrong: number; over: boolean; day: number }
/** One line: you see it once, and then you play it from memory. */
function Drill({ job, onNext, onLeave, count }: { job: Job; onNext: () => void; onLeave: () => void; count?: string }) {
  const { rep, n } = job, line = rep.lines[n], key = lineKey(rep.id, line.moves), p = useProgress(), today = useToday();
  const steps = useMemo(() => walk(line.moves), [line]), asks = useMemo(() => yours(rep.side, line.moves), [rep, line]);
  const fresh = (show: boolean): Round => ({ at: 0, show, wrong: 0, over: false, day: today }), [kept, setR] = useKept<Round>(`drill:${key}`, fresh(!p.memory[key])), r = kept.day === today ? kept : fresh(!p.memory[key]), [note, setNote] = useState<string | null>(null), [help, setHelp] = useState(false);
  const mine = asks.includes(r.at), end = r.at >= line.moves.length, next = steps[r.at + 1];
  useEffect(() => {
    if (end || mine) return;
    const t = setTimeout(() => { play(cueFor(line.moves[r.at])); setR({ ...r, at: r.at + 1 }); }, r.at ? 520 : 800);
    return () => clearTimeout(t);
  }, [end, mine, line, r, setR]);
  useEffect(() => {
    if (!end || r.over || r.show) return;
    const t = setTimeout(() => { play('right'); progress((o) => ({ memory: { ...o.memory, [key]: remember(o.memory[key], r.wrong === 0, today) } })); setR({ ...r, over: true }); }, 350);
    return () => clearTimeout(t);
  }, [end, r, setR, key, today]);
  const again = (show: boolean) => { setNote(null); setHelp(false); setR(fresh(show)); };
  const move = (from: string, to: string, promotion?: string) => {
    const m = new Chess(steps[r.at].fen).move({ from, to, promotion });
    if (m.san === line.moves[r.at]) { play(cueFor(m.san)); setNote(null); setHelp(false); setR({ ...r, at: r.at + 1 }); return; }
    const other = alsoGood(rep, line.moves, r.at, m.san); play('wrong');
    setNote(other ? `${m.san} belongs to another line of yours. Here it goes on with ${line.moves[r.at]}.` : `Not ${m.san}. The line goes on with ${line.moves[r.at]}.`); setHelp(true);
    if (!other && !r.show) setR({ ...r, wrong: r.wrong + 1 });
  };
  const m = p.memory[key], done = asks.filter((i) => i < r.at).length, days = m ? m.due - today : 0;
  return (
    <div className="walk opening-drill">
      <div className="stage"><Board fen={steps[r.at].fen} last={r.at ? steps[r.at] : null} flipped={rep.side === 'b'} movable={mine && !end ? rep.side : null} onMove={move} arrows={mine && !end && (r.show || help) ? [{ from: next.from, to: next.to, kind: 'best' }] : []} label={rep.name} /></div>
      <div className="side">
        <article className="coach" aria-live="polite">
          <h1 className="status">{end ? (r.show ? 'Now without help' : r.wrong ? 'Finished, with help' : 'You know this line') : r.show ? 'Follow the arrow' : mine ? 'What comes now?' : 'The other side plays…'}</h1>
          <small><bdi>{rep.name}</bdi> · <bdi>{line.name}</bdi>{count && <> · <bdi>{count}</bdi></>}</small>
          <p>{note ?? (end ? (r.show ? 'You have seen it once. Play the same moves from memory.' : r.wrong ? `${r.wrong === 1 ? 'One move' : `${r.wrong} moves`} did not come by itself, so it returns tomorrow.` : learned(m) ? 'It stays with you now.' : days === 1 ? 'It comes back tomorrow.' : `It comes back in ${days} days.`) : rep.idea)}</p>
          <i className="bar" role="progressbar" aria-label="Your moves in this line" aria-valuemin={0} aria-valuemax={asks.length} aria-valuenow={done}><u style={{ width: `${(done / asks.length) * 100}%` }} /></i>
          <div className="row">
            {end && r.show && <button className="btn red big" onClick={() => again(false)}>From memory<ArrowRight size={20} /></button>}
            {end && !r.show && <button className="btn red big" onClick={() => { setR(fresh(false)); onNext(); }}><Check size={20} />Next line</button>}
            {end && !r.show && <button className="btn" onClick={() => again(false)}><RotateCcw size={18} />Once more</button>}
            {!end && !r.show && mine && !help && <button className="btn" onClick={() => { setHelp(true); setR({ ...r, wrong: r.wrong + 1 }); }}>Show me</button>}
            {!end && !r.show && <button className="btn" onClick={() => again(true)}>See it again first</button>}
            <button className="btn" onClick={() => { if (r.over) setR(fresh(false)); onLeave(); }}>Leave</button>
          </div>
        </article>
        <p className="played" dir="ltr" aria-hidden>{line.moves.slice(0, r.at).map((s, i) => `${i % 2 ? '' : `${i / 2 + 1}. `}${s}`).join(' ')}</p>
      </div>
    </div>
  );
}

/** You play both sides, and the line is yours. */
function Builder() {
  const [side, setSide] = useKept<Side>('build:side', 'w'), [moves, setMoves] = useKept<string[]>('build:moves', []), [name, setName] = useKept('build:name', '');
  const steps = useMemo(() => walk(moves), [moves]), s = steps[steps.length - 1], enough = yours(side, moves).length >= 2;
  const save = () => {
    const line = { side, name: name.trim() || `Line ${new Date().toLocaleDateString('en-GB')}`, moves };
    progress((o) => ({ own: [...(o.own ?? []).filter((x) => !(x.side === side && x.moves.join() === moves.join())), line] }));
    setMoves([]); setName(''); go(`openings/own-${side}`);
  };
  return (
    <div className="walk">
      <div className="stage"><Board fen={s.fen} last={s.from ? s : null} flipped={side === 'b'} movable="both" onMove={(from, to, promotion) => { const m = new Chess(s.fen).move({ from, to, promotion }); play(cueFor(m.san)); setMoves([...moves, m.san]); }} label="Your line" /></div>
      <div className="side">
        <h1 className="status">Put in a line of your own</h1><p className="dim">Play the moves of both sides on the board, up to the point you want to remember.</p>
        <div className="row"><button className="btn" aria-pressed={side === 'w'} onClick={() => setSide('w')}>I am White</button><button className="btn" aria-pressed={side === 'b'} onClick={() => setSide('b')}>I am Black</button></div>
        <p className="played" dir="ltr">{moves.map((x, i) => `${i % 2 ? '' : `${i / 2 + 1}. `}${x}`).join(' ') || '…'}</p>
        <label className="line-name">A name for it<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <div className="row"><button className="btn red" disabled={!enough} onClick={save}><Check size={18} />Keep this line</button><button className="btn" disabled={!moves.length} onClick={() => setMoves(moves.slice(0, -1))}><Undo2 size={18} />Take back</button><a className="btn" href="#/openings">Leave</a></div>
        {!enough && <p className="dim">It needs at least two moves of yours.</p>}
      </div>
    </div>
  );
}
