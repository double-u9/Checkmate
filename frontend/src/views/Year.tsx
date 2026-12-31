'use client';
import { useMemo, useState } from 'react';
import { mineOf } from '@/core/me';
import { RATINGS } from '@/core/types';
import { yearOf, yearsOf } from '@/core/year';
import { isArabic } from '@/i18n';
import { loadGames } from '@/lib/games';
import { allDigests } from '@/lib/mine';
import { drawYear } from '@/lib/year-card';
import { solvedDays, useProgress } from '@/lib/train';
import { RATING_LABEL } from '@/ui/art';
import { Badge, Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { CardSheet } from './Me';

const month = (i: number, long = false) => new Date(2026, i, 1).toLocaleDateString(isArabic() ? 'ar-IQ-u-nu-latn' : 'en-GB', { month: long ? 'long' : 'narrow' });
const weekday = (i: number) => new Date(2026, 1, 1 + i).toLocaleDateString(isArabic() ? 'ar-IQ' : 'en-GB', { weekday: 'long' });

export function YearView({ year }: { year?: string }) {
  const p = useProgress();
  const mine = useMemo(() => mineOf(allDigests(loadGames()), ['You', ...p.me]), [p.me]);
  const years = yearsOf(mine), y = Number(year) || years[0] || new Date().getFullYear(), s = yearOf(mine, y, solvedDays(p));
  const [card, setCard] = useState(false);
  if (!s.sum.games) return <div className="notice"><h1>{`Your year ${y}`}</h1><p>There is nothing to tell yet. Review a game of your own and it starts here.</p><a className="btn red" href="#/play">Play the engine</a></div>;
  const most = Math.max(...s.months), peak = s.months.indexOf(most), top = s.sum.top;
  return (
    <div className="year">
      <section className="year-open"><p>Your chess year</p><h1 dir="ltr">{y}</h1><b>{s.sum.games === 1 ? 'One game' : `${s.sum.games} games`}</b><small>{`and ${s.moves} moves of yours`}</small></section>
      <section><h2>{`${month(peak, true)} was your month`}</h2><div className="year-bars" role="img" aria-label={`${month(peak, true)}: ${most}`}>{s.months.map((n, i) => <span key={i} data-top={i === peak || undefined}><i style={{ height: `${(n / most) * 100}%` }} /><em>{month(i)}</em></span>)}</div>{s.day >= 0 && s.sum.games > 4 && <p>{`You play most on a ${weekday(s.day)}.`}</p>}</section>
      <section><h2>How they ended</h2><div className="year-three"><p><b>{s.sum.won}</b>won</p><p><b>{s.sum.drawn}</b>drawn</p><p><b>{s.sum.lost}</b>lost</p></div>{s.streak > 1 && <p>{`Your longest run was ${s.streak} wins in a row.`}</p>}</section>
      {(s.opening || s.rival) && <section className="year-red">{s.opening && <><p>Your opening was the</p><h2><bdi>{s.opening[0]}</bdi></h2><p>{`${s.opening[1]} times`}</p></>}{s.rival && <><p>You met most often</p><h2><bdi>{s.rival[0]}</bdi></h2><p>{`${s.rival[1]} times`}</p></>}</section>}
      <section><h2>Your moves, one by one</h2><ul className="year-ratings">{RATINGS.filter((r) => s.counts[r]).map((r) => <li key={r}><Badge rating={r} size={30} /><b>{s.counts[r]}</b><span>{RATING_LABEL[r]}</span></li>)}</ul>{s.better !== null && Math.abs(s.better) >= 1 && <p>{s.better > 0 ? `Your accuracy grew by ${s.better.toFixed(1)} from the first half of your games to the second.` : `Your accuracy fell by ${(-s.better).toFixed(1)} from the first half of your games to the second.`}</p>}</section>
      {top && <section><h2>The move of your year</h2><Board fen={top.half.top!.after} flipped={top.side === 'b'} last={top.half.top!} badge={{ square: top.half.top!.to, rating: top.half.top!.rating }} label="The move of your year" /><p>{`${top.half.top!.san} against ${top.against}`}</p></section>}
      <section className="year-end"><span aria-hidden><Piece code="K" /></span><h2>{y === new Date().getFullYear() ? 'And it is not over yet' : 'On to the next one'}</h2>{s.puzzles > 0 && <p>{`You also solved ${s.puzzles} puzzles of the day.`}</p>}<div className="row"><button className="btn red big" onClick={() => setCard(true)}>Make a picture of it</button><a className="btn big" href="#/me">My chess</a></div>
        {years.length > 1 && <div className="row">{years.map((v) => <a key={v} className="btn" aria-current={v === y || undefined} href={`#/year/${v}`} dir="ltr">{v}</a>)}</div>}</section>
      {card && <CardSheet title="Your chess year" onClose={() => setCard(false)} draw={() => drawYear(y, s)} />}
    </div>
  );
}
