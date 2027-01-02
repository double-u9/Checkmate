'use client';
import { Eye, Flag, Handshake, MessageCircle, RotateCcw, Users, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '@/i18n';
import { toMoves } from '@/core/review';
import { fromPgn } from '@/lib/games';
import { replay, type Colour } from '@/lib/online/duel';
import { dailyLink, dropDaily, leaveTable, openStage, seat, together, useOnline, watchLink } from '@/lib/online/online';
import { HOW, pgnOf, SAY, showClock, type Table } from '@/lib/online/table';
import { cueFor, play } from '@/lib/sound';
import { Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { Finale, type Outcome } from './Finale';
import { open } from './Bring';

const other = (c: Colour): Colour => (c === 'w' ? 'b' : 'w');
const leftOf = (t: Table, c: Colour, now: number) => Math.max(0, t.clock[c] - (t.since && (t.line.length % 2 ? 'b' : 'w') === c ? now - t.since : 0));

/** One player at the table: name, clock, and a fuse that burns down with the time. */
function Seat({ t, side, score, children }: { t: Table; side: Colour; score?: string; children?: React.ReactNode }) {
  const [now, setNow] = useState(() => Date.now());
  const turn = !t.over && (t.line.length % 2 ? 'b' : 'w') === side, burning = turn && t.since !== null;
  useEffect(() => { if (!burning) return; const i = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(i); }, [burning]);
  const left = leftOf(t, side, burning ? now : t.since ?? now), low = !!t.base && !t.daily && left < Math.min(20_000, t.base * 200) && !t.over;
  const word = t.said[side], [first] = useState(word?.[0] ?? 0), said = word && word[0] !== first ? SAY[word[1]] : undefined;
  return (
    <div className="seat" data-turn={turn || undefined} data-low={low || undefined} data-side={side}>
      <span className="seat-man" aria-hidden><Piece code={side === 'w' ? 'K' : 'k'} /></span>
      <span className="seat-name">{t.four ? <b className="team">{t.four.teams[side].map((c) => <span key={c} dir="auto" data-now={(!t.over && t.four!.next === c) || undefined} data-away={t.four!.away[c] || undefined}>{c === t.four!.me ? 'You' : t.four!.names[c]}</span>)}</b> : <b dir="auto">{t.names[side].name}</b>}<small>{t.names[side].rating ? `${t.names[side].rating} ` : ''}{score}{children}</small></span>
      {t.base > 0 && !(t.daily && !turn) && <time role="timer" aria-label={`Clock of ${t.names[side].name}`}>{showClock(left)}</time>}
      {t.base > 0 && <i className="fuse" aria-hidden style={{ ['--left' as string]: Math.min(1, left / (t.base * 1000)) }}><b /></i>}
      {said && <span className="shout" key={word![0]} role="status"><i aria-hidden><Piece code={side === 'w' ? said[0] : said[0].toLowerCase()} /></i>{said[1]}</span>}
    </div>
  );
}

/** The other player may be asleep, so the game says what happened to the move and offers to tell them. */
function DayNote({ t, rival, mine }: { t: Table; rival: string; mine: boolean }) {
  if (!t.code) return null;
  const link = dailyLink(t.code), text = t.waiting ? `${tr('I challenge you to a game at one move a day. You start:')} ${link}` : `${tr('It is your move in our game:')} ${link}`;
  return <div className="ask-link day-note"><b>{t.waiting ? (t.sent ? 'You can close the page. The game waits for your friend.' : 'Saving the game…') : t.claim ? `${rival} let the day pass.` : mine ? 'You have a day for this move.' : t.sent ? 'Your move is waiting for them. You can close the page.' : 'Sending your move…'}</b>
    {t.claim ? <button className="btn red" onClick={() => seat()?.claim()}>Claim the win</button> : !mine && <a className="btn red" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t.waiting ? 'Send on WhatsApp' : 'Tell them on WhatsApp'}</a>}
    {t.waiting && <input className="code" readOnly dir="ltr" value={link} aria-label="Link to the game" onFocus={(e) => e.target.select()} />}</div>;
}
function Audience({ code }: { code?: string }) {
  const [copied, setCopied] = useState(false);
  if (!code) return <button className="btn audience" onClick={() => openStage()}><Eye size={18} />Let friends watch</button>;
  const link = watchLink(code), text = `${tr('Watch my chess game live:')} ${link}`;
  return <div className="audience ask-link"><b>Whoever has this link can watch</b><div className="row"><a className="btn red" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a><button className="btn" onClick={() => { void navigator.clipboard.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => undefined); }}>{copied ? 'Copied' : 'Copy the link'}</button></div><input className="code" readOnly dir="ltr" value={link} aria-label="Link for watching" onFocus={(e) => e.target.select()} /></div>;
}

export function LiveTable({ t }: { t: Table }) {
  const { foes, note, out, purse, won, together: two, watch } = useOnline(), looking = !!t.watching;
  const me = t.me, foe = other(me), rival = t.names[foe].name;
  const g = useMemo(() => replay(t.line), [t.line]);
  const moves = useMemo(() => toMoves(g), [g]);
  const last = moves[moves.length - 1], fen = g.fen(), four = t.four, mine = !t.over && !looking && (four ? four.can : g.turn() === me), cover = !!four && four.can && four.next !== four.me;
  const [sure, setSure] = useState(false);
  const [talk, setTalk] = useState(false);
  const [ending, setEnding] = useState(false);
  const [fresh] = useState(() => t.line.length === 0 && !t.over && !t.daily);
  const stage = useRef<HTMLDivElement>(null), count = useRef(t.line.length), was = useRef(!!t.over);

  useEffect(() => { if (t.line.length > count.current && last) play(cueFor(last.san)); count.current = t.line.length; }, [t.line.length, last]);
  useEffect(() => {
    if (!!t.over === was.current) return;
    was.current = !!t.over; if (!t.over || t.over.by === 'aborted' || t.watching) return;
    const wait = setTimeout(() => setEnding(true), t.over.by === 'mate' ? 1500 : 500);
    return () => clearTimeout(wait);
  }, [t.over, t.watching]);
  useEffect(() => { if (!sure) return; const i = setTimeout(() => setSure(false), 4000); return () => clearTimeout(i); }, [sure]);

  const outcome: Outcome = !t.over || t.over.won === null ? 'draw' : t.over.won === me ? 'win' : 'loss';
  const n = Math.ceil(moves.length / 2), head = looking ? (t.over?.won ? `${t.names[t.over.won].name} won` : 'A draw') : { win: 'You won', loss: 'You lost', draw: 'A draw' }[outcome];
  const how = t.over ? (t.over.by === 'aborted' ? 'The game was called off.' : `${head} ${HOW[t.over.by]}, after ${n} ${n === 1 ? 'move' : 'moves'} against ${rival}.`) : '';
  const turnOf = t.names[g.turn()].name;
  const status = t.waiting ? 'Send your friend the link' : t.over ? (t.over.by === 'aborted' ? 'The game was called off' : `${head} ${HOW[t.over.by]}`) : cover ? `Move for ${four!.names[four!.next]}` : mine ? (g.inCheck() ? 'You are in check' : 'Your move') : four && !looking ? `${four.names[four.next]} is thinking…` : t.daily ? `Waiting for ${rival}` : `${looking ? turnOf : rival} is thinking…`;
  const d = seat();
  const review = () => { if (moves.length) open(fromPgn(pgnOf(t))); };
  const both = () => { together(moves.length); review(); };
  const s = t.rival ? foes[t.rival] : undefined;
  const again = () => { setEnding(false); d?.rematch(); };

  return (
    <div className="walk live-table">
      <div className="stage" ref={stage}>
        <Seat t={t} side={foe}>{t.away && !t.over ? 'Connection lost' : ''}</Seat>
        <div className="live-board">
          <Board solid swift={!t.daily && t.base <= 180} fen={fen} flipped={me === 'b'} movable={mine ? me : null} onMove={(a, b, p) => { d?.move(a + b + (p ?? '')); }} last={last} label={`Online game against ${rival}`} />
          {fresh && <div className="versus" aria-hidden>
            {[foe, me].map((c, i) => <div key={c} data-side={c}><span><Piece code={c === 'w' ? 'N' : 'n'} /></span><b>{i && !looking && !four ? 'You' : t.names[c].name}</b></div>)}<i /><em>{t.base / 60}+{t.inc}{t.stake ? <small>{t.stake}</small> : null}</em>
          </div>}
        </div>
        <Seat t={t} side={me} score={s ? `${s.w} : ${s.l}` : undefined} />
      </div>
      <div className="side">
        <h1 className="status" role="status" data-out={t.over && t.over.by !== 'aborted' ? outcome : undefined}>{status}</h1>
        {(!!t.eyes || !!t.stake) && <p className="table-facts">{!!t.eyes && <span><Eye size={18} />{`${t.eyes} watching`}</span>}{!!t.stake && !t.over && <span><i aria-hidden />{`${t.stake} points on the table`}</span>}{!!t.stake && !!t.over && !looking && <b className="purse" data-won={won > 0 || undefined}>{`${won > 0 ? '+' : ''}${won} points, now ${purse}`}</b>}</p>}
        {!t.connected && <p className="wire-note" role="alert"><WifiOff size={20} />Your connection dropped. The game goes on when it returns.</p>}
        {(t.fault || note) && <p className="error" role="alert">{t.fault || note}</p>}
        {t.away && !t.over && t.connected && <div className="wire-note"><WifiOff size={20} /><span>{t.claim ? `${rival} has been gone for a while.` : `Waiting for ${rival} to come back.`}</span>{t.claim && <button className="btn red" onClick={() => d?.claim()}>Claim the win</button>}</div>}
        {four && t.claim && <div className="wire-note"><WifiOff size={20} /><span>Both of them have been gone for a while.</span><button className="btn red" onClick={() => d?.claim()}>Claim the win</button></div>}
        {t.daily && !t.over && <DayNote t={t} rival={rival} mine={mine} />}
        {t.offer === 'theirs' && <div className="ask-card" role="alert"><b>{`${rival} offers a draw`}</b><div className="row"><button className="btn red" onClick={() => d?.offer()}>Accept</button>{!four && <button className="btn" onClick={() => d?.decline()}>Decline</button>}</div></div>}
        {t.over && looking && <div className="row">{moves.length > 1 && <button className="btn red big" onClick={review}>Review this game</button>}</div>}
        {t.over && !looking && <>
          {two?.here && !two.mine && two.key === t.key && <div className="ask-card" role="alert"><b>{`${rival} is looking through the game`}</b><button className="btn red" onClick={both}>Join</button></div>}
          {t.again === 'theirs' && !four && <div className="ask-card" role="alert"><b>{`${rival} wants a rematch`}</b></div>}
          <div className="row">
            {moves.length > 1 && <button className="btn red big" onClick={review}>Review this game</button>}
            {t.cup && <button className="btn red big" onClick={leaveTable}>Back to the cup</button>}
            {t.over.by !== 'aborted' && !t.cup && <button className="btn big" onClick={again} disabled={t.again === 'mine' || !!out}><RotateCcw size={18} />{four && four.again ? `Rematch, ${four.again} of 4` : t.again === 'theirs' ? 'Play again' : t.again === 'mine' ? 'Rematch asked' : 'Rematch'}</button>}
            {t.via === 'checkmate' && !t.daily && !four && !t.cup && moves.length > 1 && <button className="btn big" onClick={both}><Users size={18} />Review together</button>}
            {!t.cup && <button className="btn big" onClick={() => { if (t.daily && t.code) dropDaily(t.code); else leaveTable(); }}>{t.daily ? 'Take it off the list' : 'Leave the table'}</button>}
          </div>
        </>}
        {!t.over && !looking && !t.waiting && <div className="row">
          {moves.length < 2 && (four || t.cup) ? null : moves.length < 2 ? <button className="btn" onClick={() => d?.abort()}><X size={18} />Call it off</button>
            : <><button className="btn" data-sure={sure || undefined} onClick={() => { if (sure) d?.resign(); else setSure(true); }}><Flag size={18} />{sure ? 'Tap again to resign' : 'Resign'}</button>
              <button className="btn" onClick={() => d?.offer()} disabled={!!t.offer}><Handshake size={18} />{t.offer === 'mine' ? 'Draw offered' : 'Offer draw'}</button></>}
          {d?.say && <button className="btn" aria-expanded={talk} onClick={() => setTalk(!talk)}><MessageCircle size={18} />React</button>}
        </div>}
        {(talk || (t.over && d?.say)) && <div className="says-row">{SAY.map(([man, text], i) => <button key={text} aria-label={text} onClick={() => { d?.say?.(i); setTalk(false); }}><Piece code={me === 'w' ? man : man.toLowerCase()} /><span>{text}</span></button>)}</div>}
        {t.url && <a className="link" href={t.url} target="_blank" rel="noreferrer">See this game on Lichess</a>}
        {moves.length > 0 && <MoveList moves={moves} ply={moves.length} onPick={() => undefined} />}
        {t.daily && !t.over && <button className="btn audience" onClick={() => { if (t.waiting && t.code) dropDaily(t.code); else leaveTable(); }}>{t.waiting ? 'Cancel this game' : 'Back to the hall'}</button>}
        {!looking && !t.daily && !t.over && <Audience code={watch?.code} />}
        {looking && !t.over && <p className="dim">You are watching. The players see how many friends look on, and nothing else.</p>}
        {!t.over && !looking && <p className="dim">{t.daily ? 'Play it with your own head: no engine and no help from others.' : 'Hints, ratings and the review stay closed until the game ends.'}</p>}
      </div>
      {ending && t.over && <Finale mate={last?.san.endsWith('#') ? last : undefined} outcome={outcome} how={tr(how)} fen={fen} side={me} flipped={me === 'b'} rated={[]} over={() => stage.current?.querySelector('.board')?.getBoundingClientRect()} onReview={review} onAgain={t.cup ? leaveTable : again} again={t.cup ? 'Back to the cup' : undefined} onClose={() => setEnding(false)} />}
    </div>
  );
}
