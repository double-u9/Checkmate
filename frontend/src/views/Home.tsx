'use client';
import { Chess } from 'chess.js';
import { ArrowRight, Camera, FileUp, Search, Trash2, GraduationCap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CLASSICS } from '@/core/classics';
import type { Rating } from '@/core/types';
import { fetchGames, fetchLichessGame, fromPgn, gameLink, ImportError, loadGames, parseText, removeGame, saveGame, searchGames, type Found, type Game, type Site } from '@/lib/games';
import { tr } from '@/i18n';
import { keep, useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { Board } from '@/ui/Board';
import { Method } from './Method';
import { Ratings } from './Ratings';
import { Today } from './Train';
import { isCalm } from '@/lib/settings';

/** The end of the Opera Game, on a loop: the whole product in four seconds. */
const REEL: { at: number; rating: Rating }[] = [{ at: 28, rating: 'good' }, { at: 29, rating: 'best' }, { at: 30, rating: 'forced' }, { at: 31, rating: 'brilliant' }, { at: 32, rating: 'forced' }, { at: 33, rating: 'best' }];
function Reel() {
  const moves = useMemo(() => { const g = new Chess(); g.loadPgn(CLASSICS[0].pgn); return g.history({ verbose: true }); }, []);
  const [i, setI] = useState(3);
  useEffect(() => {
    if (isCalm()) return;
    const t = setTimeout(() => setI((v) => (v + 1) % REEL.length), i === 3 ? 3600 : i === 5 ? 2800 : 1300);
    return () => clearTimeout(t);
  }, [i]);
  const m = moves[REEL[i].at - 1];
  return <Board fen={m.after} last={m} badge={{ square: m.to, rating: REEL[i].rating }} label="The end of the Opera Game, 1858. Morphy gives up his queen on b8 and mates with the rook" />;
}

/** Whose games, how many, over which days, and how many could not be read. */
export const foundNote = (f: Found, who: string) => [`${f.games.length} games of ${who}`, f.from && f.to && (f.from === f.to ? f.from : `${f.from} to ${f.to}`), f.skipped && `${f.skipped} could not be read`].filter(Boolean).join(', ');

export function open(game: Game) { saveGame(game); go(`review/${game.id}`); }

export function Home() {
  const [text, setText] = useKept('home:text', '');
  const [site, setSite] = useKept<'paste' | Site>('home:site', 'paste');
  const [user, setUser] = useKept('home:user', '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [list, setList] = useKept<{ games: Game[]; note: string } | null>('home:list', null);
  const [saved, setSaved] = useState<Game[]>(loadGames);
  const [find, setFind] = useKept('home:find', '');
  const found = useMemo(() => searchGames(saved, saved.length > 5 ? find : ''), [saved, find]);
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);

  // Leaving while a site answers loses nothing: what comes is kept for the next visit, and nobody is sent anywhere.
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const arrive = (game: Game) => { if (here.current) open(game); else saveGame(game); };
  const attempt = async (job: () => Promise<void> | void) => {
    setError(''); setBusy(true);
    try { await job(); } catch (e) { setError(e instanceof ImportError ? e.message : 'Something went wrong. Try again.'); }
    setBusy(false);
  };
  const read = (raw: string) => attempt(async () => {
    const link = gameLink(raw);
    if (link) return arrive(await fetchLichessGame(link));
    if (/^\s*https?:\/\/\S*chess\.com\//.test(raw)) throw new ImportError('chess.com does not let other sites open a game link. Use the chess.com tab with a username, or copy the PGN from the Share button there.');
    const p = parseText(raw);
    if (p.kind === 'fen') return go(`board/${encodeURIComponent(p.fen)}`);
    if (p.games.length === 1) return arrive(p.games[0]);
    show(p.games, `${p.games.length} games${p.skipped ? `, ${p.skipped} could not be read` : ''}`);
  });
  const show = (games: Game[], note: string) => { if (!here.current) return keep('home:list', { games, note }); setList({ games, note }); setTimeout(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const readFile = (f?: File) => { if (f) void attempt(async () => { if (f.size > 8e6) throw new ImportError('That file is over 8 MB. Split it into smaller files.'); await read(await f.text()); }); };

  return (
    <div className="home">
      <section className="hero" data-over={over || undefined}
        onPointerMove={(e) => {
          // The board leans towards the mouse.
          if (e.pointerType !== 'mouse') return;
          const b = e.currentTarget.getBoundingClientRect();
          e.currentTarget.style.setProperty('--ry', `${(((e.clientX - b.left) / b.width) - 0.5) * 11}deg`);
          e.currentTarget.style.setProperty('--rx', `${(0.5 - ((e.clientY - b.top) / b.height)) * 9}deg`);
        }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); readFile(e.dataTransfer.files[0]); }}>
        <div className="hero-text">
          <h1><span className="ln"><span>Every move,</span></span>{' '}<span className="ln"><span>rated.</span></span></h1>
          <p>Bring a game. Find the brilliant move you missed, and the one you played.</p>
          {saved[0] && <button type="button" className="continue" onClick={() => go(`review/${saved[0].id}`)}><span>Continue</span><b>{saved[0].white} against {saved[0].black}</b><ArrowRight size={18} /></button>}
          <form className="bring" onSubmit={(e) => { e.preventDefault(); if (site === 'paste') void read(text); else void attempt(async () => { const f = await fetchGames(site, user); show(f.games, foundNote(f, user.trim())); }); }}>
            <div className="tabs" role="tablist" aria-label="Where is your game?">
              {([['paste', 'Paste'], ['chess.com', 'chess.com'], ['lichess', 'Lichess']] as const).map(([id, name]) => (
                <button key={id} type="button" role="tab" aria-selected={site === id} onClick={() => { setSite(id); setError(''); }}>{name}</button>
              ))}
            </div>
            {site === 'paste' ? (
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} aria-label="Game or position" placeholder="PGN, FEN or a Lichess link" />
            ) : (
              <input value={user} onChange={(e) => setUser(e.target.value)} autoCapitalize="none" autoComplete="off" spellCheck={false} aria-label={`${site} username`} placeholder={`${site} username`} />
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row">
              <button className="btn red big" disabled={busy}>{busy ? 'Reading…' : site === 'paste' ? 'Review' : 'Find games'}<ArrowRight size={20} /></button>
              <button type="button" className="btn" onClick={() => file.current?.click()}><FileUp size={18} />Open file</button>
              <button type="button" className="btn" onClick={() => go('scan')}><Camera size={18} />Photo</button>
            </div>
            <input ref={file} type="file" accept=".pgn,.txt,text/plain,application/x-chess-pgn" hidden onChange={(e) => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
          </form>
        </div>
        <div className="hero-board"><Reel /></div>
      </section>

      {list && (
        <section ref={results} className="shelf">
          <h2>{list.note}</h2>
          <ul className="games">{list.games.map((g) => <li key={g.id}><GameRow game={g} /></li>)}</ul>
        </section>
      )}
      {saved.length > 0 && (
        <section className="shelf">
          <h2>Your games</h2>
          {saved.length > 5 && <div className="find"><Search size={18} aria-hidden /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} aria-label="Search your games" placeholder="A name, a date, an opening, or 1-0" /></div>}
          {found.length === 0 && <p className="dim" role="status">No game of yours matches that.</p>}
          <ul className="games">{found.map((g) => (
            <li key={g.id}><GameRow game={g} /><button className="icon" aria-label={`Remove ${g.white} against ${g.black}`} onClick={() => { if (!removeGame(g.id)) setError('This browser did not allow the change.'); setSaved(loadGames()); }}><Trash2 size={16} /></button></li>
          ))}</ul>
        </section>
      )}
      <Today />
      <section className="shelf"><a className="door" href="#/learn"><GraduationCap size={22} aria-hidden /><span><b>New to chess?</b><small>Learn it by playing, from the first piece to the first mate</small></span><ArrowRight size={18} aria-hidden /></a></section>
      <Ratings />
      <section className="shelf">
        <h2>No game at hand? Start with a legend</h2>
        <ul className="legends">
          {CLASSICS.map((c) => (
            <li key={c.id}><button onClick={() => open({ ...fromPgn(c.pgn), event: c.title })}><time>{c.year}</time><b>{c.title}</b><span>{c.players}</span><em>{c.hook}</em></button></li>
          ))}
        </ul>
      </section>
      <Method />
      <footer>
        <p>Free, with no account and no ads. The engine is Stockfish 19 lite, under the GPL. Opening names come from the Lichess opening table. Checkmate is not connected to chess.com or Lichess.</p>
      </footer>
    </div>
  );
}

function GameRow({ game }: { game: Game }) {
  return (
    <button className="game" onClick={() => open(game)}>
      <b>{game.white}</b><span className="score">{game.result.replace('1/2-1/2', '½–½').replace('-', '–')}</span><b>{game.black}</b>
      <small>{[game.event, game.date, tr(`${Math.ceil(game.plies / 2)} moves`)].filter(Boolean).join(', ')}</small>
      {game.review && <small className="done">{game.review.white.accuracy.toFixed(0)} : {game.review.black.accuracy.toFixed(0)}</small>}
    </button>
  );
}
