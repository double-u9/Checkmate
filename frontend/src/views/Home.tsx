'use client';
import { Chess } from 'chess.js';
import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CLASSICS } from '@/core/classics';
import type { Rating } from '@/core/types';
import { loadGames } from '@/lib/games';
import { go } from '@/lib/route';
import { Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { GameRow } from './Bring';
import { Method } from './Method';
import { Ratings } from './Ratings';
import { Today } from './Train';
import { firstVisit, isCalm, updateSettings, useSettings, type Settings } from '@/lib/settings';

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

/** What people come to do, each with its own door. */
const DOORS: [to: string, piece: string, name: string, what: string, glass: 'white' | 'red' | 'dark'][] = [
  ['play', 'K', 'Play the computer', 'Six levels, from easy to very hard', 'white'],
  ['train', 'N', 'Solve puzzles', 'A new one every day, and hundreds more', 'red'],
  ['online', 'R', 'Play with people', 'A friend by link, or anyone online', 'dark'],
  ['learn', 'P', 'Learn chess', 'From the first move, step by step', 'white'],
  ['review', 'Q', 'Review a game', 'See every mistake, and why', 'red'],
  ['scan', 'B', 'Photo to board', 'A picture becomes a position', 'dark'],
];
const TONGUES: [Settings['lang'], string][] = [['en', 'English'], ['ar', 'العربية'], ['tr', 'Türkçe'], ['fa', 'فارسی'], ['ckb', 'کوردی']];

export function Home() {
  const [saved] = useState(loadGames), [fresh, setFresh] = useState(firstVisit), { lang } = useSettings();
  return (
    <div className="home">
      <section className="hero">
        <div className="hero-text">
          {fresh && <div className="tongues" role="group" aria-label="Language">{TONGUES.map(([l, name]) => <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => { updateSettings({ lang: l }); if (l === 'en') setFresh(false); }}>{name}</button>)}</div>}
          <h1><span className="ln"><span>Your move.</span></span></h1>
          <p>Play, solve and learn, then see where your game turned. What do you want to do?</p>
        </div>
        <div className="opening-board">
          <ul className="doors">{DOORS.map(([to, piece, name, what, glass]) => <li key={to} data-c={glass}><a href={`#/${to}`}><i aria-hidden><Piece code={glass === 'red' ? piece.toLowerCase() : piece} /></i><b>{name}</b><small>{what}</small></a></li>)}</ul>
          <div className="hero-board"><Reel /></div>
        </div>
        <div className="hero-foot">
          {saved[0] && <button type="button" className="continue" onClick={() => go(`review/${saved[0].id}`)}><span>Continue</span><b>{saved[0].white} against {saved[0].black}</b><ArrowRight size={18} /></button>}
          <a className="everything" href="#/more">See everything the app can do<ArrowRight size={18} aria-hidden /></a>
        </div>
      </section>
      <Today />
      {saved.length > 0 && (
        <section className="shelf">
          <div className="row between"><h2>Your games</h2><a className="btn" href="#/review">{`All your games (${saved.length})`}</a></div>
          <ul className="games">{saved.slice(0, 4).map((g) => <li key={g.id}><GameRow game={g} /></li>)}</ul>
        </section>
      )}
      <Ratings />
      <footer>
        <a className="everything" href="#/about">How a move gets its rating, and what stays on your device<ArrowRight size={18} aria-hidden /></a>
        <p>Free, with no account and no ads. The engine is Stockfish 19 lite, under the GPL. Opening names come from the Lichess opening table. Checkmate is not connected to chess.com or Lichess.</p>
      </footer>
    </div>
  );
}

/** How a rating is made and where your data is, on a page of its own. */
export function AboutView() {
  return <div className="page about"><h1>How it works</h1><Method /></div>;
}
