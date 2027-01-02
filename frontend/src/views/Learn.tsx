'use client';
import { Moves, Scene } from '@/ui/Art';
import { Row } from '@/ui/Rows';
import { Ways } from '@/ui/Ways';
import { dueLines } from './Openings';
import { useToday } from './Train';
import { ArrowRight, Check, Lightbulb, RotateCcw, Star, Swords, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { answer, begin, COURSE, grade, LESSONS, TEACHERS, way, type Going, type Lesson } from '@/core/lessons';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { hush, sayAloud, useVoice } from '@/lib/say';
import { isCalm, useSettings } from '@/lib/settings';
import { cueFor, play } from '@/lib/sound';
import { progress, useProgress } from '@/lib/train';
import { Board, type Arrow } from '@/ui/Board';
import { Piece } from '@/ui/Badge';

const Stars = ({ n, size = 15 }: { n: number; size?: number }) => <span className="stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((k) => <Star key={k} size={size} data-on={k <= n || undefined} aria-hidden />)}</span>;

export function LearnView({ what }: { what?: string }) {
  const l = LESSONS.find((x) => x.id === what);
  return l ? <Lesson_ l={l} /> : <Path />;
}

/** All the lessons, as a road from the first piece to the first game. */
function Path() {
  const done = useProgress().lessons ?? {}, next = LESSONS.find((l) => !done[l.id]), n = Object.keys(done).length;
  const { kids } = useSettings(), p = useProgress(), due = dueLines(p, useToday()).length;
  return (
    <div className="setup learn">
      <Ways of="learn" now="learn" />
      <h1>{kids ? 'Come and play' : 'Lessons from zero'}</h1>
      <p className="lead">{n === LESSONS.length ? 'You know the whole game. Come back for the stars that are missing.' : 'Six pieces teach you the game. You learn every rule by moving, not by reading.'}</p>
      {next && <a className="btn red big" href={`#/learn/${next.id}`}>{n ? 'Go on' : 'Start'}<ArrowRight size={20} aria-hidden /></a>}
      {!kids && <section className="list-of"><ul>
        <Row icon="openings" name="Openings" what={due ? `Lines to repeat: ${due}` : 'Find the ones that suit you, and learn them by playing'} href="#/openings" />
        <Row icon="words" name="The words of chess" what="Fork, pin, zugzwang: each one played out on a board" href="#/terms" />
        <Row icon="flag" name="Endings" what="Eleven that everyone needs" href="#/train/endings" />
      </ul></section>}
      {COURSE.map((c) => (
        <section key={c.name} className={c === COURSE[0] ? 'six' : 'rest'}><h2>{c.name}</h2>
          <ul>{c.lessons.map((l) => (
            <li key={l.id}><a href={`#/learn/${l.id}`} data-next={l === next || undefined} data-done={!!done[l.id] || undefined}>
              {c === COURSE[0] ? <Moves of={l.who} /> : <Scene id={l.id} />}<span><b>{l.name}</b><small>{l.about}</small><Stars n={done[l.id] ?? 0} size={17} /></span>
            </a></li>))}</ul>
        </section>
      ))}
      <a className="door" href="#/tower/dov"><i aria-hidden><Piece code="p" /></i><span><b>Your first real game</b><small>Dov at the door of the tower is half asleep. Beat him.</small></span><ArrowRight size={18} aria-hidden /></a>
    </div>
  );
}

function Lesson_({ l }: { l: Lesson }) {
  const { kids } = useSettings(), voice = useVoice();
  const [i, setI] = useKept(`learn:${l.id}:step`, 0), [slips, setSlips] = useKept(`learn:${l.id}:slips`, 0), [extra, setExtra] = useKept(`learn:${l.id}:extra`, 0);
  const s = l.steps[Math.min(i, l.steps.length - 1)], over = i >= l.steps.length;
  const [at, setAt] = useState<Going>(() => begin(s)), [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const [told, setTold] = useState<{ kind: 'no' | 'well'; text: string } | null>(null), [arrows, setArrows] = useState<Arrow[]>([]);
  const won = told?.kind === 'well', name = TEACHERS[l.who], text = over ? '' : told?.text ?? s.say, stars = grade(extra, 0, slips);

  useEffect(() => { if (kids && text) sayAloud(text); return hush; }, [kids, text]);

  const reset = (step = s) => { setAt(begin(step)); setLast(null); setTold(null); setArrows([]); };
  const move = (from: string, to: string, promotion?: string) => {
    if (won) return;
    const a = answer(s, at, from + to + (promotion ?? '')); if (!a) return;
    setArrows([]);
    if (a.no) {
      play('wrong'); setSlips(slips + 1); setTold({ kind: 'no', text: a.no });
      setLast(null); return;
    }
    const star = a.next.stars.length < at.stars.length;
    setAt(a.next); setLast({ from, to }); setTold(null); play(star || a.done ? 'right' : cueFor(a.san));
    if (a.done) { setTold({ kind: 'well', text: s.well ?? 'Well done!' }); setExtra(extra + Math.max(0, a.next.moves.length - (way(s, begin(s))?.length ?? 0))); }
  };
  const next = () => {
    const n = i + 1; setI(n); setTold(null); setLast(null); setArrows([]);
    if (n < l.steps.length) setAt(begin(l.steps[n]));
    else { play('end'); progress((p) => ({ lessons: { ...p.lessons, [l.id]: Math.max(p.lessons?.[l.id] ?? 0, stars) } })); }
  };
  const hint = () => {
    const w = way(s, at); setSlips(slips + 1);
    if (!w) { reset(); setTold({ kind: 'no', text: 'Let us start this one again. It is easier from the beginning.' }); return; }
    setArrows([{ from: w[0].slice(0, 2), to: w[0].slice(2, 4), kind: 'best' }]);
  };
  const restart = () => { setI(0); setSlips(0); setExtra(0); reset(l.steps[0]); };
  const after = LESSONS[LESSONS.indexOf(l) + 1];

  if (over) return (
    <div className="learn learnt" data-calm={isCalm() || undefined}>
      <div className="buddy" aria-hidden><Piece code={l.who.toUpperCase()} /></div>
      <h1>{l.name}</h1><Stars n={stars} size={44} />
      <p className="lead">{stars === 3 ? 'Perfect. Not one move too many.' : 'You have got it. Fewer moves and no slips bring three stars.'}</p>
      <div className="row">
        {after ? <button className="btn red big" onClick={() => go(`learn/${after.id}`)}>Next: {after.name}<ArrowRight size={20} aria-hidden /></button>
          : <button className="btn red big" onClick={() => go('tower/dov')}><Swords size={20} aria-hidden />Your first real game</button>}
        <button className="btn" onClick={restart}><RotateCcw size={18} aria-hidden />Once more</button><a className="btn" href="#/learn">All lessons</a>
      </div>
    </div>
  );
  return (
    <div className="learn lesson">
      <header><a className="icon" href="#/learn" aria-label="All lessons"><X size={22} /></a><h1>{l.name}</h1>
        <ol aria-label={`Step ${i + 1} of ${l.steps.length}`}>{l.steps.map((_, k) => <li key={k} data-on={k < i || (k === i && won) || undefined} data-now={k === i || undefined} />)}</ol></header>
      <Board fen={at.fen} movable={won ? null : 'w'} onMove={move} last={last} arrows={arrows} label={l.name}>
        {at.stars.map((q) => <i key={q} className="goal-star" style={{ left: `${(q.charCodeAt(0) - 97) * 12.5}%`, top: `${(8 - Number(q[1])) * 12.5}%` }}><Star aria-hidden /><span className="sr">{`Star on ${q}`}</span></i>)}
      </Board>
      <div className="says" data-kind={told?.kind}>
        <div className="buddy" key={text} aria-hidden><Piece code={l.who.toUpperCase()} /></div>
        <div><b>{name}</b><p role="status">{text}</p>
          <div className="row">
            {won ? <button className="btn red big" onClick={next} autoFocus>{i + 1 < l.steps.length ? 'Next' : 'Finish'}<ArrowRight size={20} aria-hidden /></button> : <>
              <button className="btn" onClick={hint}><Lightbulb size={18} aria-hidden />Hint</button>
              <button className="btn" onClick={() => reset()} disabled={!at.moves.length}><RotateCcw size={18} aria-hidden />Start again</button></>}
            {voice && <button className="btn" onClick={() => sayAloud(text)} aria-label="Read it to me"><Volume2 size={18} aria-hidden /></button>}
          </div></div>
        {won && <Check className="tick" size={26} aria-hidden />}
      </div>
    </div>
  );
}
