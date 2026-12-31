'use client';
import { Chess } from 'chess.js';
import { useEffect, useMemo, useState } from 'react';
import { TERMS } from '@/core/terms';
import { useKept } from '@/lib/keep';
import { isCalm } from '@/lib/settings';
import { Board } from './Board';

const ALL = TERMS.flatMap((g) => g.terms);
/** A glossary in which every word is played out on the board, again and again. */
export function TermsView() {
  const [id, setId] = useKept('terms:at', ALL[0].id), at = Math.max(0, ALL.findIndex((t) => t.id === id)), t = ALL[at];
  const steps = useMemo(() => { const g = new Chess(t.fen); return [{ fen: t.fen, from: '', to: '', san: '' }, ...t.moves.split(' ').map((s) => { const m = g.move(s); return { fen: m.after, from: m.from, to: m.to, san: m.san }; })]; }, [t]);
  const [run, setRun] = useState({ id, i: 0 }), i = run.id === t.id ? run.i : 0, s = steps[i];
  useEffect(() => {
    const end = i === steps.length - 1, wait = setTimeout(() => setRun({ id: t.id, i: end ? 0 : i + 1 }), end ? (isCalm() ? 6000 : 3200) : i ? 1100 : 1300);
    return () => clearTimeout(wait);
  }, [i, steps, t.id]);
  const show = (k: string) => { setId(k); setRun({ id: k, i: 0 }); document.querySelector('.terms')?.scrollIntoView({ block: 'start' }); };
  const step = (d: number) => show(ALL[(at + d + ALL.length) % ALL.length].id);
  return (
    <div className="walk terms">
      <div className="stage"><Board key={t.id} fen={s.fen} last={s.from ? s : null} flipped={t.id === 'fool'} marks={i ? {} : Object.fromEntries((t.mark ?? []).map((q) => [q, 'var(--red)']))} label={t.name} /></div>
      <div className="side">
        <article className="coach" aria-live="polite"><h1 className="status">{t.name}</h1><p>{t.what}</p>
          <p className="played" aria-hidden><b dir="ltr">{steps.slice(1).map((m, k) => <span key={k} data-now={k === i - 1 || undefined}>{m.san} </span>)}</b></p>
          <div className="row"><button className="btn" onClick={() => step(-1)}>Previous word</button><button className="btn red" onClick={() => step(1)}>Next word</button></div></article>
        {TERMS.map((g) => <section key={g.name} className="term-list"><h2>{g.name}</h2><div className="row">{g.terms.map((x) => <button key={x.id} className="btn" aria-pressed={x.id === t.id} onClick={() => show(x.id)}>{x.name}</button>)}</div></section>)}
      </div>
    </div>
  );
}
