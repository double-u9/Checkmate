'use client';
/** The storm of the game as a wave, and the time each move took. */
import { useMemo } from 'react';
import { clocks, drama, type Pace } from '@/core/drama';
import type { GameReview } from '@/core/types';

const MOOD = { calm: ['A calm game', 'Hardly a wave from start to end.'], lively: ['A lively game', 'It had its moments.'], wild: ['A wild game', 'Nobody was safe.'] };
const time = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `${s < 10 ? s.toFixed(1) : Math.round(s)}s`);

export function Pulse({ review, pgn, names, onPick }: { review: GameReview; pgn: string; names: [string, string]; onPick: (ply: number) => void }) {
  const d = useMemo(() => drama(review), [review]), c = useMemo(() => clocks(pgn, review.moves), [pgn, review]);
  const n = d.swings.length;
  if (n < 6) return null;
  const X = (i: number) => ((i + 0.5) / n) * 1000, H = (v: number) => 4 + Math.min(1, Math.sqrt(v / 60)) * 92;
  // One smooth line above and the same one below: the higher the wave, the more that move changed.
  const side = (sign: number) => d.swings.map((v, i) => { const x = X(i), y = 100 - sign * H(v), px = i ? X(i - 1) : 0, py = i ? 100 - sign * H(d.swings[i - 1]) : 100, mid = (px + x) / 2; return `C${mid} ${py} ${mid} ${y} ${x} ${y}`; });
  const top = `M0 100${side(1).join('')}L1000 100`, low = `M0 100${side(-1).join('')}L1000 100`;
  const pick = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); onPick(Math.max(1, Math.min(n, Math.ceil(((e.clientX - b.left) / b.width) * n)))); };
  const long = c ? Math.max(1, ...c.spent.map((t) => t ?? 0)) : 1, peak = review.moves[d.peak - 1];
  return (
    <section className="pulse" data-mood={d.mood}>
      <header><h3>{MOOD[d.mood][0]}</h3><b aria-label={`Drama ${d.score} of 100`}>{d.score}</b></header>
      <p>{d.turns > 1 ? `The lead changed hands ${d.turns} times.` : d.turns === 1 ? 'The lead changed hands once.' : MOOD[d.mood][1]}</p>
      <button type="button" className="wave" aria-label="Go to the biggest wave" onPointerUp={pick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d.peak); } }}>
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden><path d={top} /><path d={low} /></svg>
        <i style={{ left: `${X(d.peak - 1) / 10}%` }}><span dir="ltr">{peak.san}</span></i>
      </button>
      {c && <>
        <h3>Time on each move</h3>
        <div className="clocks" role="img" aria-label="Time on each move">{c.spent.map((t, i) => <i key={i} data-side={review.moves[i].side} data-bad={['mistake', 'miss', 'blunder'].includes(review.moves[i].rating) || undefined} style={{ height: `${Math.max(3, Math.sqrt((t ?? 0) / long) * 100)}%` }} />)}</div>
        <p className="dim">Red bars are the moves that went wrong.</p>
        <ul>
          <li><button type="button" className="link" onClick={() => onPick(c.longest)}>{`The longest think: ${review.moves[c.longest - 1].san}, ${time(c.spent[c.longest - 1] ?? 0)}`}</button></li>
          <Paced name={names[0]} p={c.w} onPick={onPick} /><Paced name={names[1]} p={c.b} onPick={onPick} />
        </ul>
      </>}
    </section>
  );
}

function Paced({ name, p, onPick }: { name: string; p: Pace; onPick: (ply: number) => void }) {
  const go = p.hasty[0] ?? p.long[0];
  return <li><b><bdi>{name}</bdi></b>{' '}<span>{`${time(p.avg)} a move`}</span>{p.wrong !== null && <span>{`, ${time(p.wrong)} on the moves that went wrong`}</span>}<span>.</span>
    {go !== undefined && <>{' '}<button type="button" className="link" onClick={() => onPick(go)}>{p.hasty.length ? (p.hasty.length === 1 ? 'One mistake was rushed.' : `${p.hasty.length} mistakes were rushed.`) : 'A long think ended in a mistake.'}</button></>}</li>;
}
