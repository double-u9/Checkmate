'use client';
import { Chess } from 'chess.js';
import { ArrowRight, BookA, CalendarDays, Castle, Flame, HeartCrack, Network, RotateCcw, Share2, Swords, Target, Timer, UserRound, GraduationCap } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answers, fromFriend, dailyIndex, dayOf, fromGames, learned, mateIn, players, queue, raceOrder, remember, streak, type Puzzle } from '@/core/puzzles';
import { isArabic, tr } from '@/i18n';
import { loadGames } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { cueFor, play } from '@/lib/sound';
import { oneMore, progress, useBank, useProgress, type Progress, solvedDays } from '@/lib/train';
import { dueLines } from './Openings';
import { DrillShelf, DrillView, isDrill } from './Drills';
import { LESSONS } from '@/core/lessons';
import { Board } from '@/ui/Board';
import { Remind } from '@/ui/Remind';
import { Solver, type Result } from '@/ui/Solver';

/** The date of today, and it moves on when the app stays open past midnight. */
export function useToday() {
  const [today, set] = useState(() => dayOf(new Date()));
  useEffect(() => { const t = setInterval(() => set(dayOf(new Date())), 30_000); return () => clearInterval(t); }, []);
  return today;
}
function useMine() {
  const p = useProgress(), today = useToday();
  const games = useMemo(() => loadGames(), []);
  const names = useMemo(() => players(games), [games]);
  // Games against the engine call you "You", so those need no question.
  const me = useMemo(() => [...new Set(['You', ...p.me])], [p.me]);
  const all = useMemo(() => fromGames(games, me), [games, me]);
  return { names, me, all, now: useMemo(() => queue(all, p.memory, today), [all, p.memory, today]), done: all.filter((x) => learned(p.memory[x.id])).length };
}

export function Today() {
  const p = useProgress(), today = useToday(), { all } = useBank(), { now } = useMine();
  const daily = all?.length ? all[dailyIndex(today, all.length)] : null, did = p.daily[today], run = streak(solvedDays(p), today), climbed = Object.keys(p.tower).length;
  return (
    <section className="shelf today">
      <h2>Train today</h2>
      <div className="today-grid">
        <a className="today-daily" href="#/train/daily">
          {daily && <Board fen={daily.fen} flipped={daily.side === 'b'} label="Puzzle of the day" />}
          <span><CalendarDays size={22} aria-hidden /><b>Puzzle of the day</b><small>{did ? (did.shown ? 'Seen. A new one comes at midnight.' : 'Solved. A new one comes at midnight.') : 'One position, the same for everyone.'}</small>{run > 0 && <em><Flame size={16} aria-hidden />{run === 1 ? '1 day in a row' : `${run} days in a row`}</em>}</span>
        </a>
        <a href="#/train/mine"><Target size={22} aria-hidden /><b>Your own mistakes</b><small>{now.length ? `${now.length} waiting for you` : 'Made from the games you review'}</small></a>
        <a href="#/train"><Timer size={22} aria-hidden /><b>All puzzles</b><small>Mates, a race against time, and survival</small></a>
        <a href="#/me"><UserRound size={22} aria-hidden /><b>My chess</b><small>Your weak spots, your plan for today and your badges</small></a>
        <a href="#/tower"><Castle size={22} aria-hidden /><b>The Red Tower</b><small>{climbed ? `${climbed} of 10 floors climbed` : 'A story of ten opponents, each with their own rules'}</small></a>
      </div>
    </section>
  );
}

export function TrainView({ what }: { what?: string }) {
  const { all, failed, retry } = useBank();
  if (what === 'mine') return <Mine />;
  if (what && isDrill(what)) return <DrillView what={what} />;
  if (what?.startsWith('friend/')) return <Friend code={what.slice(7)} />;
  if (failed) return <div className="notice" role="alert"><h1>The puzzles did not load</h1><p>Check your connection and try again.</p><button className="btn red" onClick={retry}>Try again</button></div>;
  if (!all) return <div className="notice"><p>Setting up the puzzles…</p></div>;
  if (what === 'daily') return <Daily all={all} />;
  if (what === 'race' || what === 'survival') return <Run all={all} mode={what} key={what} />;
  const n = /^mate-([1-3])$/.exec(what ?? '')?.[1];
  if (n) return <Set_ all={all} n={Number(n)} key={n} />;
  return <Hub all={all} />;
}

function Hub({ all }: { all: Puzzle[] }) {
  const p = useProgress(), today = useToday(), { now, done } = useMine(), run = streak(solvedDays(p), today), lines = dueLines(p, today).length, learnt = Object.keys(p.lessons ?? {}).length;
  return (
    <div className="setup hub">
      <h1>Train</h1>
      <p className="lead">Every puzzle here has one right answer, checked by the engine. No account, no limit.</p>
      <ul className="legends">
        <li><button onClick={() => go('train/daily')}><time>{run}</time><b>Puzzle of the day</b><span>{run === 1 ? 'day in a row' : 'days in a row'}</span><em>{p.daily[today] ? 'Done for today.' : 'Waiting for you.'}</em></button></li>
        <li><button onClick={() => go('train/mine')}><time>{now.length}</time><b>Your own mistakes</b><span>From the games you reviewed</span><em>{done ? `${done} learned for good.` : 'Each one comes back until it stays.'}</em></button></li>
        <li><button onClick={() => go('train/race')}><time>3:00</time><b>Race</b><span>As many as you can in three minutes</span><em>Your best: {p.best.race ?? 0}</em></button></li>
        <li><button onClick={() => go('train/survival')}><time>3</time><b>Survival</b><span>Three mistakes and it is over</span><em>Your best: {p.best.survival ?? 0}</em></button></li>
        {[1, 2, 3].map((n) => { const set = all.filter((x) => mateIn(x) === n); return set.length > 0 && <li key={n}><button onClick={() => go(`train/mate-${n}`)}><time>{n}</time><b>{n === 1 ? 'Mate in one' : `Mate in ${n}`}</b><span>{set.length} puzzles</span><em>{set.filter((x) => p.memory[x.id]?.step).length} solved</em></button></li>; })}
      </ul>
      <Remind />
      <a className="door" href="#/learn"><GraduationCap size={22} aria-hidden /><span><b>Lessons from zero</b><small>{learnt ? `Lessons done: ${learnt} of ${LESSONS.length}` : 'Learn chess by playing it, from the first piece to the first mate'}</small></span><ArrowRight size={18} aria-hidden /></a>
      <a className="door" href="#/openings"><Network size={22} aria-hidden /><span><b>Openings</b><small>{lines ? `Lines to repeat: ${lines}` : 'Find the ones that suit you, and learn them by playing'}</small></span><ArrowRight size={18} aria-hidden /></a>
      <a className="door" href="#/terms"><BookA size={22} aria-hidden /><span><b>The words of chess</b><small>Fork, pin, zugzwang: each one played out on a board</small></span><ArrowRight size={18} aria-hidden /></a>
      <DrillShelf />
      <p className="dim">The engine found these positions in its own games. They come from no other site.</p>
    </div>
  );
}

export const credit = (x: Puzzle, r: Result) => progress((p) => ({ ...(r.shown ? {} : oneMore(p)), memory: { ...p.memory, [x.id]: remember(p.memory[x.id], !r.wrong && !r.hints && !r.shown, dayOf(new Date())) } }));

function Daily({ all }: { all: Puzzle[] }) {
  const p = useProgress(), today = useToday(), x = all[dailyIndex(today, all.length)], did = p.daily[today], run = streak(solvedDays(p), today);
  const [sent, setSent] = useState('');
  const date = new Date().toLocaleDateString(isArabic() ? 'ar-IQ-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long' });
  const how = !did ? '' : did.shown ? 'I needed the answer' : did.wrong ? `Solved after ${did.wrong} wrong ${did.wrong === 1 ? 'try' : 'tries'}` : did.hints ? 'Solved with a hint' : 'Solved at first sight';
  const share = async () => {
    const text = `${tr('Checkmate, puzzle of the day')} ${date}\n${tr(how)}${run > 1 ? `\n${tr(`${run} days in a row`)}` : ''}\n${location.origin}${location.pathname}#/train/daily`;
    try {
      if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); setSent('Copied. Paste it anywhere.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setSent('This browser did not allow it.'); }
  };
  return (
    <Solver key={x.id} puzzle={x} title="Puzzle of the day" note={date}
      onSolved={(r) => { if (!p.daily[today]) { progress((q) => ({ daily: { ...q.daily, [today]: { wrong: r.wrong, hints: r.hints, shown: r.shown } } })); credit(x, r); } }}
      next={{ label: 'More puzzles', go: () => go('train') }}>
      {did && <div className="after"><p><Flame size={18} aria-hidden />{run === 1 ? '1 day in a row' : `${run} days in a row`}</p><button className="btn" onClick={share}><Share2 size={16} />Share the result</button>{sent && <small role="status">{sent}</small>}<Remind /></div>}
    </Solver>
  );
}

function Set_({ all, n }: { all: Puzzle[]; n: number }) {
  const p = useProgress(), today = useToday();
  const set = useMemo(() => all.filter((x) => mateIn(x) === n), [all, n]);
  // The order is settled when you arrive, so that solving one does not swap the one on the board.
  const [order] = useState(() => { const q = queue(set, p.memory, today); return q.length ? q : set; });
  const [i, setI] = useState(0), x = order[i % order.length];
  return <Solver key={x.id} puzzle={x} title={n === 1 ? 'Mate in one' : `Mate in ${n}`} note={`${set.filter((q) => p.memory[q.id]?.step).length} of ${set.length} solved`} onSolved={(r) => credit(x, r)} next={{ label: 'Next', go: () => setI(i + 1) }} />;
}

/** A position that a friend sent in a link. */
function Friend({ code }: { code: string }) {
  const [x] = useState(() => fromFriend(code));
  if (!x) return <div className="notice" role="alert"><h1>This puzzle did not come through whole</h1><p>Ask your friend to send the link again.</p><a className="btn red" href="#/train">More puzzles</a></div>;
  return <Solver puzzle={x} title="Can you solve it?" note="A friend sent you this position." onSolved={(r) => { if (!r.shown) progress(oneMore); }} next={{ label: 'More puzzles', go: () => go('train') }} />;
}

function Mine() {
  const p = useProgress(), { names, me, all, now, done } = useMine();
  const [round, setRound] = useKept<{ ids: string[]; i: number } | null>('train:mine', null);
  const order = round?.ids.map((id) => all.find((x) => x.id === id)).filter((x) => x !== undefined), i = round?.i ?? 0;
  const setI = (n: number) => setRound({ ids: order!.map((x) => x.id), i: n });
  const others = names.filter((n) => n !== 'You');
  const pick = (n: string) => progress((q) => ({ me: q.me.some((m) => m.toLowerCase() === n.toLowerCase()) ? q.me.filter((m) => m.toLowerCase() !== n.toLowerCase()) : [...q.me, n] }));
  if (order && order[i]) {
    const x = order[i], was = x.was!;
    return <Solver key={x.id} puzzle={x} title="Your own mistakes" note={`${i + 1} of ${order.length}${was.date ? `, ${was.date}` : ''}`} onSolved={(r) => credit(x, r)}
      next={i + 1 < order.length ? { label: 'Next', go: () => setI(i + 1) } : { label: 'Finish', go: () => setRound(null) }} />;
  }
  return (
    <div className="setup hub">
      <h1>Your own mistakes</h1>
      <p className="lead">Every mistake, miss and blunder in your reviewed games becomes a puzzle. It comes back after 1, 3, 7 and 21 days, until it stays with you.</p>
      {others.length > 0 && <fieldset><legend>Which of these is you?</legend><div className="row names">{others.slice(0, 16).map((n) => <button key={n} className="btn" aria-pressed={me.some((m) => m.toLowerCase() === n.toLowerCase())} onClick={() => pick(n)}>{n}</button>)}</div></fieldset>}
      {all.length > 0 ? <>
        <dl className="tally"><div><dt>Waiting for you</dt><dd>{now.length}</dd></div><div><dt>Coming back later</dt><dd>{all.length - now.length - done}</dd></div><div><dt>Learned</dt><dd>{done}</dd></div></dl>
        <button className="btn red big" onClick={() => setRound({ ids: (now.length ? now : [...new Set([...all.filter((x) => !learned(p.memory[x.id])), ...all])]).slice(0, 30).map((x) => x.id), i: 0 })}>{now.length ? 'Start' : 'Practise anyway'}</button>
      </> : <div className="empty"><p>{names.length ? (others.length ? 'Mark your name above. If nothing shows up then, those games had no real mistakes of yours.' : 'No real mistakes in your reviewed games so far.') : 'Nothing here yet. Play or bring in a game and let it be reviewed. Its mistakes turn up here by themselves.'}</p>
        <div className="row"><a className="btn red" href="#/play"><Swords size={18} />Play the engine</a><a className="btn" href="#/">Bring in a game</a></div></div>}
    </div>
  );
}

const LONG = 180;
interface Going { order: string[]; i: number; at: number; line: string[]; score: number; wrong: number; until: number; over: boolean; best: boolean }
/** Quick puzzles in a row: against the clock, or until three mistakes. A wrong move ends that puzzle. */
export function Run({ all, mode }: { all: Puzzle[]; mode: 'race' | 'survival' | 'steady' }) {
  const p = useProgress(), by = useMemo(() => new Map(all.map((x) => [x.id, x])), [all]);
  const [run, setRun] = useKept<Going | null>(`run:${mode}`, null);
  const [flash, setFlash] = useState<{ fen: string; uci: string; ok: boolean } | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const race = mode === 'race', steady = mode === 'steady', name = race ? 'Race' : steady ? 'Do not blunder' : 'Survival', left = run ? Math.max(0, Math.ceil((run.until - clock) / 1000)) : LONG;
  const start = () => { setClock(Date.now()); setRun({ order: raceOrder(all, Math.random).map((x) => x.id), i: 0, at: 0, line: [], score: 0, wrong: 0, until: Date.now() + LONG * 1000, over: false, best: false }); };
  const finish = useCallback((r: Going) => {
    const record = r.score > (p.best[mode] ?? 0);
    if (record) progress((q) => ({ best: { ...q.best, [mode]: r.score } }));
    setRun({ ...r, over: true, best: record }); play('end');
  }, [mode, p.best, setRun]);
  useEffect(() => { if (!race || !run || run.over) return; const t = setInterval(() => setClock(Date.now()), 250); return () => clearInterval(t); }, [race, run]);
  useEffect(() => { if (race && run && !run.over && left <= 0) finish(run); }, [race, run, left, finish]);

  const x = run && by.get(run.order[run.i % run.order.length]);
  const g = new Chess(x?.fen);
  run?.line.forEach((u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
  const fen = g.fen(), latest = run?.line[run.line.length - 1] ?? x?.lead?.uci;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const onMove = (from: string, to: string, promotion?: string) => {
    if (!run || !x) return;
    const c = new Chess(fen), m = c.move({ from, to, promotion }), ok = answers(x, fen, m.lan, run.at);
    play(cueFor(m.san));
    const end = ok && (c.isCheckmate() || run.at + 1 >= x.line.length);
    if (ok && !end) {
      setRun({ ...run, line: [...run.line, m.lan, x.line[run.at + 1]], at: run.at + 2 });
      return;
    }
    setFlash({ fen: m.after, uci: m.lan, ok }); play(ok ? 'right' : 'wrong');
    if (ok) progress(oneMore);
    const then: Going = { ...run, i: run.i + 1, at: 0, line: [], score: run.score + (ok ? 1 : 0), wrong: run.wrong + (ok ? 0 : 1) };
    timer.current = setTimeout(() => { setFlash(null); if (!race && then.wrong >= 3) finish(then); else setRun(then); }, ok ? 380 : 800);
  };

  if (!run || run.over) return (
    <div className="setup hub">
      <h1>{name}</h1>
      {run ? <><p className="score-big" data-best={run.best || undefined}><b>{run.score}</b><span>{run.best ? 'A new best' : `Your best: ${(p.best[mode] ?? 0)}`}</span></p><p className="lead">{run.wrong === 1 ? '1 mistake' : `${run.wrong} mistakes`}</p></>
        : <p className="lead">{race ? 'Three minutes. Solve as many as you can. They start easy and get harder.' : steady ? 'In each position one move holds and every other move loses. The first three slips end the run.' : 'No clock. The first three mistakes end the run.'}</p>}
      <div className="row"><button className="btn red big" onClick={start}>{run ? <><RotateCcw size={20} />Again</> : 'Start'}</button><a className="btn big" href="#/train">All puzzles</a></div>
      {!run && <p className="dim">Your best: {(p.best[mode] ?? 0)}</p>}
    </div>
  );
  return (
    <div className="walk puzzle">
      <div className="stage"><Board fen={flash?.fen ?? fen} flipped={x!.side === 'b'} movable={flash ? null : x!.side} onMove={onMove}
        last={flash ? { from: flash.uci.slice(0, 2), to: flash.uci.slice(2, 4) } : latest ? { from: latest.slice(0, 2), to: latest.slice(2, 4) } : null}
        marks={flash ? { [flash.uci.slice(2, 4)]: flash.ok ? 'var(--paper)' : 'var(--red)' } : {}} label={`Puzzle, ${x!.side === 'w' ? 'White' : 'Black'} to move`} /></div>
      <div className="side">
        <div className="run" data-hurry={(race && left <= 20) || undefined}>
          <b aria-label="Score">{run.score}</b>
          {race ? <time role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</time> : <span className="lives" aria-label={`${3 - run.wrong} lives left`}>{[0, 1, 2].map((k) => <HeartCrack key={k} size={26} data-lost={k < run.wrong || undefined} aria-hidden />)}</span>}
        </div>
        <h1 className="status" role="status">{x!.side === 'w' ? 'White to move' : 'Black to move'}</h1>
        <p className="dim">{steady ? 'One move holds. All the others lose.' : mateIn(x!) === 1 ? 'Mate in one.' : mateIn(x!) ? `Mate in ${mateIn(x!)}.` : 'Find the move that wins.'}</p>
        <div className="row"><button className="btn" onClick={() => finish(run)}>Stop</button></div>
      </div>
    </div>
  );
}
