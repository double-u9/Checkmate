'use client';
import { Ways } from '@/ui/Ways';
import { FileUp, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ENOUGH, likelyPlayer, namesIn, scout, score, type Scouting, type Tally } from '@/core/scout';
import { fetchGames, ImportError, parseText, type Game, type Site } from '@/lib/games';
import { keep, useKept } from '@/lib/keep';
import { loadBook } from '@/lib/useReview';
import { foundNote, open } from './Bring';

export function ScoutView() {
  const [site, setSite] = useKept<Site>('scout:site', 'chess.com');
  const [user, setUser] = useKept('scout:user', '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [found, setFound] = useKept<{ s: Scouting; games: Game[]; note?: string } | null>('scout:found', null);
  /** A file with games of several people, until someone says who it is about. */
  const [which, setWhich] = useState<{ games: Game[]; note?: string } | null>(null);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const file = useRef<HTMLInputElement>(null);

  const read = async (load: () => Promise<{ games: Game[]; player?: string; note?: string }>) => {
    setBusy(true); setError(''); setWhich(null);
    try {
      const { games, player, note } = await load();
      const who = player ?? likelyPlayer(games);
      if (!who) { setWhich({ games, note }); setBusy(false); return; }
      const book = await loadBook();
      const named = games.map((g) => {
        const c = new Chess(); c.loadPgn(g.pgn);
        let opening: string | undefined;
        for (const m of c.history({ verbose: true }).slice(0, 24)) opening = book?.(m.after)?.name.split(':')[0] ?? opening;
        return { ...g, opening };
      });
      const s = scout(named, who);
      if (!s.games) throw new ImportError(`None of these games were played by ${who}.`);
      const all = { s, games, note };
      if (here.current) setFound(all); else keep('scout:found', all);
    } catch (e) { setError(e instanceof ImportError ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  return (
    <div className="scout">
      <Ways of="review" now="scout" /><h1>Know who you are facing</h1>
      <p className="lead">Bring the games of any player. See what they open with, where they lose and what to aim for.</p>
      <form className="bring" onSubmit={(e) => { e.preventDefault(); void read(async () => { const player = user.trim().replace(/^@/, ''), f = await fetchGames(site, user, 100); return { games: f.games, player, note: foundNote(f, player) }; }); }}>
        <div className="tabs" role="tablist" aria-label="Site">{(['chess.com', 'lichess'] as const).map((s) => <button key={s} type="button" role="tab" aria-selected={site === s} onClick={() => setSite(s)}>{s === 'lichess' ? 'Lichess' : s}</button>)}</div>
        <input value={user} onChange={(e) => setUser(e.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false} aria-label="Username" placeholder="Username" />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn red big" disabled={busy}><Search size={18} />{busy ? 'Reading games…' : 'Scout'}</button>
          <button type="button" className="btn" onClick={() => file.current?.click()}><FileUp size={18} />Open a PGN file</button></div>
        <input ref={file} type="file" accept=".pgn,.txt,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(async () => { const p = parseText(await f.text()); if (p.kind === 'fen') throw new ImportError('That file holds a position, not games.'); return { games: p.games, note: p.skipped ? `${p.games.length} games, ${p.skipped} could not be read` : undefined }; }); }} />
      </form>
      {which && (
        <section className="whose" role="group" aria-label="Who is the report about?"><h2>Who is the report about?</h2>
          <div className="row">{namesIn(which.games).slice(0, 12).map((p) => <button key={p.name} className="btn" onClick={() => void read(async () => ({ ...which, player: p.name }))}><bdi>{p.name}</bdi> <small>{p.games}</small></button>)}</div></section>
      )}
      {found && !which && <Sheet {...found} />}
    </div>
  );
}

function Sheet({ s, games, note }: { s: Scouting; games: Game[]; note?: string }) {
  return (
    <section className="dossier" aria-label={`Report on ${s.player}`}>
      <h2>{s.player}</h2>
      <p className="lead">{s.games} {s.games === 1 ? 'game' : 'games'}, {s.averageMoves} moves on average.{' '}{s.games < ENOUGH * 2 && <span>That is a small sample, so read this as a hint, not a pattern.</span>}</p>
      {note && <p className="dim">{note}.{s.unfinished > 0 && ` ${s.unfinished} had no result, so they are not in the scores.`}</p>}
      {s.notes.length > 0 && <ul className="notes">{s.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
      <div className="cols">
        <Table title="By colour" rows={[s.asWhite, s.asBlack]} />
        <Table title="First move as White" rows={s.firstMoves.slice(0, 5)} />
        {s.answers.slice(0, 2).map((a) => <Table key={a.to} title={`Against 1. ${a.to}`} rows={a.replies.slice(0, 5)} />)}
        <Table title="Openings" rows={s.openings} />
      </div>
      <h3>Games</h3>
      <ul className="games">{games.slice(0, 12).map((g) => <li key={g.id}><button className="game" onClick={() => open(g)}><b>{g.white}</b><span className="score">{g.result.replace('1/2-1/2', '½–½')}</span><b>{g.black}</b></button></li>)}</ul>
    </section>
  );
}
function Table({ title, rows }: { title: string; rows: Tally[] }) {
  if (!rows.some((r) => r.games)) return null;
  return (
    <div className="tally"><h3>{title}</h3>
      {rows.filter((r) => r.games).map((r) => (
        <div key={r.name}><span>{r.name}</span><small>{r.games}</small>
          <div className="wdl" role="img" aria-label={`${r.wins} won, ${r.draws} drawn, ${r.losses} lost`}><i style={{ flex: r.wins }} data-k="w">{r.wins || ''}</i><i style={{ flex: r.draws }} data-k="d">{r.draws || ''}</i><i style={{ flex: r.losses }} data-k="l">{r.losses || ''}</i></div>
          <b>{r.games >= ENOUGH ? `${Math.round(score(r))}%` : ''}</b></div>
      ))}
    </div>
  );
}
