'use client';
import { Search } from 'lucide-react';
import { useMemo } from 'react';
import { FEATURES, findFeatures, type Feature, type Part } from '@/core/features';
import { tr } from '@/i18n';
import { useKept } from '@/lib/keep';
import { Row } from '@/ui/Rows';

/** Everything the app can do on one page, with a search that knows the other words for it. */
export function MoreView({ onSettings }: { onSettings: (at: Part) => void }) {
  const [text, setText] = useKept('more:find', ''), found = useMemo(() => findFeatures(text, tr), [text]), asked = text.trim() !== '';
  const line = (f: Feature) => <Row key={f.name} icon={f.icon} name={f.name} what={f.what} href={f.to && `#/${f.to}`} onClick={f.set && (() => onSettings(f.set!))} />;
  return (
    <div className="page more">
      <h1>Everything in one place</h1>
      <p className="lead">Every feature and every setting. Look for one, or scroll.</p>
      <div className="find"><Search size={18} aria-hidden /><input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Find a feature" placeholder="Puzzles, language, backup…" /></div>
      {asked && found.length === 0 && <p className="dim" role="status">Nothing by that name. Try another word.</p>}
      {asked ? <section className="list-of"><ul>{found.map(line)}</ul></section>
        : FEATURES.map((g) => <section key={g.name} className="list-of"><h2>{g.name}</h2><ul>{g.items.map(line)}</ul></section>)}
    </div>
  );
}
