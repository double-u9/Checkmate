'use client';
import { Search } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { FEATURES, findFeatures, PUZZLES, type Feature, type Part } from '@/core/features';
import { level, mineOf, points, rankOf } from '@/core/me';
import { tr } from '@/i18n';
import { loadGames } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { deedsOf } from '@/lib/level';
import { allDigests } from '@/lib/mine';
import { solvedDays, useProgress } from '@/lib/train';
import { Moves, Patch, Ring, Wave } from '@/ui/Art';
import { Badge, Piece } from '@/ui/Badge';
import { Row } from '@/ui/Rows';

/** How good you are so far, as a picture for the part about you. */
function Mine() {
  const p = useProgress(), digests = useMemo(() => allDigests(loadGames()), []), at = level(points(deedsOf(p, mineOf(digests, ['You', ...p.me]), solvedDays(p))));
  return <Ring part={at.part} piece={rankOf(at.n)[1]} n={at.n} />;
}
/** What stands on the first door of each part. */
const ART: Record<string, { tone: 'red' | 'white' | 'dark'; art: ReactNode }> = {
  Play: { tone: 'red', art: <span className="duel"><Piece code="k" /><Piece code="K" /></span> },
  Puzzles: { tone: 'dark', art: <Patch rows={['..k.', '.p.p', '..N.', 'R...']} on="00 20 10" hit="02" /> },
  Learn: { tone: 'white', art: <Moves of="n" /> },
  'Review a game': { tone: 'dark', art: <span className="verdict"><Wave /><Badge rating="brilliant" size={34} /><Badge rating="blunder" size={34} /></span> },
  'Photos and real boards': { tone: 'red', art: <span className="shot"><Patch rows={['r.k.', '.p.p', '.P..', '.K.R']} /></span> },
  You: { tone: 'white', art: <Mine /> },
  Settings: { tone: 'dark', art: <span className="tongue">{['A', 'ع', 'پ', 'Ş'].map((t) => <i key={t}>{t}</i>)}</span> },
};

/** Everything the app can do on one page, with a search that knows the other words for it. */
export function MoreView({ onSettings }: { onSettings: (at: Part) => void }) {
  const [text, setText] = useKept('more:find', ''), found = useMemo(() => findFeatures(text, tr), [text]), asked = text.trim() !== '';
  const line = (f: Feature) => <Row key={f.name} icon={f.icon} name={f.name} what={f.what} href={f.to && `#/${f.to}`} onClick={f.set && (() => onSettings(f.set!))} />;
  const lead = (f: Feature, group: string) => {
    const { tone, art } = ART[group], inner = <><span><b>{f.name}</b><small>{f.what}</small></span><i aria-hidden>{art}</i></>;
    return f.to ? <a className="lead-on" data-tone={tone} href={`#/${f.to}`}>{inner}</a> : <button type="button" className="lead-on" data-tone={tone} onClick={() => onSettings(f.set!)}>{inner}</button>;
  };
  const jump = (i: number) => document.getElementById(`more-${i}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  return (
    <div className="page more">
      <h1>Everything in one place</h1>
      <p className="lead">Every feature and every setting. Look for one, or scroll.</p>
      <div className="find"><Search size={20} aria-hidden /><input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Find a feature" placeholder="Puzzles, language, backup…" /></div>
      {asked && found.length === 0 && <p className="dim" role="status">Nothing by that name. Try another word.</p>}
      {asked ? found.length > 0 && <section className="list-of"><ul>{found.map(line)}</ul></section> : <>
        <div className="jumps">{FEATURES.map((g, i) => <button key={g.name} type="button" onClick={() => jump(i)}>{g.name}</button>)}</div>
        {FEATURES.map((g, i) => <section key={g.name} id={`more-${i}`} className="part-of"><h2>{g.name}</h2>{lead(g.items[0], g.name)}<div className="list-of">{g.name === 'Puzzles' ? <><ul>{line(g.items[1])}</ul>{PUZZLES.map((q) => <section key={q.name}><h3>{q.name}</h3><ul>{q.items.filter((f) => g.items.includes(f)).map(line)}</ul></section>)}</> : <ul>{g.items.slice(1).map(line)}</ul>}</div></section>)}
      </>}
    </div>
  );
}
