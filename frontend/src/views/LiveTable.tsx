'use client';
import { Flag, Handshake, MessageCircle, RotateCcw, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '@/i18n';
import { toMoves } from '@/core/review';
import { fromPgn } from '@/lib/games';
import { replay, type Colour } from '@/lib/online/duel';
import { leaveTable, seat, useOnline } from '@/lib/online/online';
import { HOW, pgnOf, SAY, showClock, type Table } from '@/lib/online/table';
import { cueFor, play } from '@/lib/sound';
import { Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { Finale, type Outcome } from './Finale';
import { open } from './Home';

const other = (c: Colour): Colour => (c === 'w' ? 'b' : 'w');
const leftOf = (t: Table, c: Colour, now: number) => Math.max(0, t.clock[c] - (t.since && (t.line.length % 2 ? 'b' : 'w') === c ? now - t.since : 0));

/** One player at the table: name, clock, and a fuse that burns down with the time. */
function Seat({ t, side, score, children }: { t: Table; side: Colour; score?: string; children?: React.ReactNode }) {
  const [now, setNow] = useState(() => Date.now());
  const turn = !t.over && (t.line.length % 2 ? 'b' : 'w') === side, burning = turn && t.since !== null;
  useEffect(() => { if (!burning) return; const i = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(i); }, [burning]);
  const left = leftOf(t, side, burning ? now : t.since ?? now), low = !!t.base && left < Math.min(20_000, t.base * 200) && !t.over;
  const word = t.said[side], [first] = useState(word?.[0] ?? 0), said = word && word[0] !== first ? SAY[word[1]] : undefined;
  return (
    <div className="seat" data-turn={turn || undefined} data-low={low || undefined} data-side={side}>
      <span className="seat-man" aria-hidden><Piece code={side === 'w' ? 'K' : 'k'} /></span>
      <span className="seat-name"><b dir="auto">{t.names[side].name}</b><small>{t.names[side].rating ? `${t.names[side].rating} ` : ''}{score}{children}</small></span>
      {t.base > 0 && <time role="timer" aria-label={`Clock of ${t.names[side].name}`}>{showClock(left)}</time>}
      {t.base > 0 && <i className="fuse" aria-hidden style={{ ['--left' as string]: Math.min(1, left / (t.base * 1000)) }}><b /></i>}
      {said && <span className="shout" key={word![0]} role="status"><i aria-hidden><Piece code={side === 'w' ? said[0] : said[0].toLowerCase()} /></i>{said[1]}</span>}
    </div>
  );
}

export function LiveTable({ t }: { t: Table }) {
  const { foes, note, out } = useOnline();
  const me = t.me, foe = other(me), rival = t.names[foe].name;
  const g = useMemo(() => replay(t.line), [t.line]);
  const moves = useMemo(() => toMoves(g), [g]);
  const last = moves[moves.length - 1], fen = g.fen(), mine = !t.over && g.turn() === me;
  const [sure, setSure] = useState(false);
  const [talk, setTalk] = useState(false);
  const [ending, setEnding] = useState(false);
  const [fresh] = useState(() => t.line.length === 0 && !t.over);
  const stage = useRef<HTMLDivElement>(null), count = useRef(t.line.length), was = useRef(!!t.over);

  useEffect(() => { if (t.line.length > count.current && last) play(cueFor(last.san)); count.current = t.line.length; }, [t.line.length, last]);
  useEffect(() => {
    if (!!t.over === was.current) return;
    was.current = !!t.over; if (!t.over || t.over.by === 'aborted') return;
    const wait = setTimeout(() => setEnding(true), t.over.by === 'mate' ? 1500 : 500);
    return () => clearTimeout(wait);
  }, [t.over]);
  useEffect(() => { if (!sure) return; const i = setTimeout(() => setSure(false), 4000); return () => clearTimeout(i); }, [sure]);

  const outcome: Outcome = !t.over || t.over.won === null ? 'draw' : t.over.won === me ? 'win' : 'loss';
  const n = Math.ceil(moves.length / 2), head = { win: 'You won', loss: 'You lost', draw: 'A draw' }[outcome];
  const how = t.over ? (t.over.by === 'aborted' ? 'The game was called off.' : `${head} ${HOW[t.over.by]}, after ${n} ${n === 1 ? 'move' : 'moves'} against ${rival}.`) : '';
  const status = t.over ? (t.over.by === 'aborted' ? 'The game was called off' : `${head} ${HOW[t.over.by]}`) : mine ? (g.inCheck() ? 'You are in check' : 'Your move') : `${rival} is thinking…`;
  const d = seat();
  const review = () => { if (moves.length) open(fromPgn(pgnOf(t))); };
  const s = t.rival ? foes[t.rival] : undefined;
  const again = () => { setEnding(false); d?.rematch(); };

  return (
    <div className="walk live-table">
      <div className="stage" ref={stage}>
        <Seat t={t} side={foe}>{t.away && !t.over ? 'Connection lost' : ''}</Seat>
        <div className="live-board">
          <Board fen={fen} flipped={me === 'b'} movable={mine ? me : null} onMove={(a, b, p) => { d?.move(a + b + (p ?? '')); }} last={last} label={`Online game against ${rival}`} />
          {fresh && <div className="versus" aria-hidden>
            {[foe, me].map((c, i) => <div key={c} data-side={c}><span><Piece code={c === 'w' ? 'N' : 'n'} /></span><b>{i ? 'You' : rival}</b></div>)}<i /><em>{t.base / 60}+{t.inc}</em>
          </div>}
        </div>
        <Seat t={t} side={me} score={s ? `${s.w} : ${s.l}` : undefined} />
      </div>
      <div className="side">
        <h1 className="status" role="status" data-out={t.over && t.over.by !== 'aborted' ? outcome : undefined}>{status}</h1>
        {!t.connected && <p className="wire-note" role="alert"><WifiOff size={20} />Your connection dropped. The game goes on when it returns.</p>}
        {(t.fault || note) && <p className="error" role="alert">{t.fault || note}</p>}
        {t.away && !t.over && t.connected && <div className="wire-note"><WifiOff size={20} /><span>{t.claim ? `${rival} has been gone for a while.` : `Waiting for ${rival} to come back.`}</span>{t.claim && <button className="btn red" onClick={() => d?.claim()}>Claim the win</button>}</div>}
        {t.offer === 'theirs' && <div className="ask-card" role="alert"><b>{`${rival} offers a draw`}</b><div className="row"><button className="btn red" onClick={() => d?.offer()}>Accept</button><button className="btn" onClick={() => d?.decline()}>Decline</button></div></div>}
        {t.over && <>
          {t.again === 'theirs' && <div className="ask-card" role="alert"><b>{`${rival} wants a rematch`}</b></div>}
          <div className="row">
            {moves.length > 1 && <button className="btn red big" onClick={review}>Review this game</button>}
            {t.over.by !== 'aborted' && <button className="btn big" onClick={again} disabled={t.again === 'mine' || !!out}><RotateCcw size={18} />{t.again === 'theirs' ? 'Play again' : t.again === 'mine' ? 'Rematch asked' : 'Rematch'}</button>}
            <button className="btn big" onClick={leaveTable}>Leave the table</button>
          </div>
        </>}
        {!t.over && <div className="row">
          {moves.length < 2 ? <button className="btn" onClick={() => d?.abort()}><X size={18} />Call it off</button>
            : <><button className="btn" data-sure={sure || undefined} onClick={() => { if (sure) d?.resign(); else setSure(true); }}><Flag size={18} />{sure ? 'Tap again to resign' : 'Resign'}</button>
              <button className="btn" onClick={() => d?.offer()} disabled={!!t.offer}><Handshake size={18} />{t.offer === 'mine' ? 'Draw offered' : 'Offer draw'}</button></>}
          {d?.say && <button className="btn" aria-expanded={talk} onClick={() => setTalk(!talk)}><MessageCircle size={18} />React</button>}
        </div>}
        {(talk || (t.over && d?.say)) && <div className="says-row">{SAY.map(([man, text], i) => <button key={text} aria-label={text} onClick={() => { d?.say?.(i); setTalk(false); }}><Piece code={me === 'w' ? man : man.toLowerCase()} /><span>{text}</span></button>)}</div>}
        {t.url && <a className="link" href={t.url} target="_blank" rel="noreferrer">See this game on Lichess</a>}
        {moves.length > 0 && <MoveList moves={moves} ply={moves.length} onPick={() => undefined} />}
        {!t.over && <p className="dim">Hints, ratings and the review stay closed until the game ends.</p>}
      </div>
      {ending && t.over && <Finale outcome={outcome} how={tr(how)} fen={fen} side={me} flipped={me === 'b'} rated={[]} over={() => stage.current?.querySelector('.board')?.getBoundingClientRect()} onReview={review} onAgain={again} onClose={() => setEnding(false)} />}
    </div>
  );
}
