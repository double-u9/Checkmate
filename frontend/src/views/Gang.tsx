'use client';
import { Check, Copy, Crown, Play, RotateCcw, Send, Swords } from 'lucide-react';
import { useState } from 'react';
import { tr } from '@/i18n';
import { CUP, standings } from '@/lib/online/pairs';
import type { GangView } from '@/lib/online/gang';
import { gangDo, gangLink, leaveGang } from '@/lib/online/online';
import { Piece } from '@/ui/Badge';

const MEN = { '2v2': ['K', 'k', 'Q', 'q'], cup: ['N', 'b', 'R', 'q'] };

/** Four chairs, and the link that fills them. */
export function Lounge({ g }: { g: GangView }) {
  const [done, setDone] = useState(false);
  const pairs = g.kind === '2v2', link = gangLink(g.code, g.kind), sat = g.seats.filter(Boolean).length, all = g.seats.every((s) => s?.here);
  const text = `${tr(pairs ? 'Come and play chess, two against two:' : 'Come and play in our chess cup for four:')} ${link}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the link can still be selected */ } };
  if (g.full) return <section className="duel-card waiting"><h1>All four chairs are taken</h1><p>Ask your friends for a new link, or make a room of your own.</p><button className="btn red big" onClick={leaveGang}>Back to the hall</button></section>;
  return (
    <section className="lounge" aria-live="polite">
      <h1>{pairs ? 'Two against two' : 'A cup for four'}</h1>
      <p>{pairs ? 'One board, two teams. Partners take turns and share a clock, and may not tell each other what to play.' : 'Everyone plays everyone, three games each. A win is one point, a draw is half.'} <bdi dir="ltr">{g.tc}</bdi></p>
      <div className="four" data-kind={g.kind}>
        {g.seats.map((s, i) => <button key={i} className="chair" data-side={pairs ? (i % 2 ? 'b' : 'w') : undefined} data-sat={!!s || undefined} data-me={i === g.me || undefined} data-away={(s && !s.here) || undefined} disabled={!!s || !g.found} onClick={() => gangDo()?.sit(i)} aria-label={s ? s.name : 'Free chair'}>
          <span aria-hidden key={s?.id ?? 'free'}><Piece code={MEN[g.kind][i]} /></span><b dir="auto">{s ? s.name : 'Free chair'}</b>{i === g.me && <small>You</small>}</button>)}
        <i aria-hidden>{pairs ? 'VS' : <Crown size={26} />}</i>
      </div>
      {!g.found ? <p>Looking for the room. Whoever made it must have the page open.</p> : sat < 4 ? <>
        <a className="btn red big" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Send size={20} />Send on WhatsApp</a>
        <button className="btn" onClick={copy}>{done ? <Check size={18} /> : <Copy size={18} />}{done ? 'Copied' : 'Copy the link'}</button>
        <input className="code" readOnly dir="ltr" value={link} aria-label="Link to the room" onFocus={(e) => e.target.select()} />
        <p className="dim">{pairs ? 'The same link seats three friends. Tap a free chair to change sides.' : 'The same link seats three friends.'}</p></>
        : g.host ? <button className="btn red big" disabled={!all} onClick={() => gangDo()?.start()}><Play size={20} />{all ? 'Start' : 'Waiting for someone to come back'}</button>
          : <p>{`Everyone is here. ${g.seats.find((s) => s)?.name ? 'Whoever made the room starts it.' : ''}`}</p>}
      <button className="link" onClick={leaveGang}>Leave the room</button>
    </section>
  );
}

const half = (n: number) => `${Math.floor(n) || (n % 1 ? '' : 0)}${n % 1 ? '½' : ''}`;
/** The cup between games: who leads, who plays whom, and at the end the podium. */
export function CupView({ g }: { g: GangView }) {
  const rows = standings(g.res), over = g.round > 2, name = (i: number) => g.seats[i]!.name, waits = g.ok >= g.round;
  const best = rows.filter((r) => r.place === 1), played = Object.keys(g.res).length;
  const mid = !over && !!g.res[CUP.findIndex((_, i) => Math.floor(i / 2) === g.round && !!g.res[i] && CUP[i].includes(g.me))];
  return (
    <section className="cup">
      {over ? <>
        <h1>{best.length > 1 ? 'A shared cup' : best[0].chair === g.me ? 'The cup is yours' : `${name(best[0].chair)} takes the cup`}</h1>
        <div className="podium" aria-hidden>{[rows[1], rows[0], rows[2]].map((r) => <div key={r.chair} data-place={r.place} style={{ ['--h' as string]: 4 - r.place }}><span>{r.place === 1 && <Crown size={30} />}<Piece code={MEN.cup[r.chair]} /></span><b dir="auto">{name(r.chair)}</b><em>{r.place}</em></div>)}{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ ['--i' as string]: i, ['--x' as string]: (i * 37) % 100 }} />)}</div>
      </> : <h1>{`Round ${g.round + 1} of 3`}</h1>}
      {!over && <div className="cup-next">
        {mid ? <p>Your game is done. The next round starts when the other one ends.</p> : <>
          <b>{`You play ${name(g.rival)}`}</b><small>{CUP[g.game][0] === g.me ? 'You have White' : 'You have Black'}</small>
          {!waits ? <button className="btn red big" onClick={() => gangDo()?.ready()}><Swords size={20} />I am ready</button> : g.absent ? <><p>{`${name(g.rival)} is not here.`}</p><button className="btn red" onClick={() => gangDo()?.takePoint()}>Take the point</button></> : <p className="wait">{`Waiting for ${name(g.rival)}`}</p>}</>}
      </div>}
      <ol className="ladder">{rows.map((r) => <li key={r.chair} data-me={r.chair === g.me || undefined} data-away={!g.seats[r.chair]!.here || undefined} style={{ ['--p' as string]: r.points / 3 }}><em>{r.place}</em><span aria-hidden><Piece code={MEN.cup[r.chair]} /></span><b><bdi>{name(r.chair)}</bdi></b><small>{`${r.played} of 3 played`}</small><strong>{half(r.points)}</strong></li>)}</ol>
      <div className="rounds">{[0, 1, 2].map((r) => <div key={r} data-now={r === g.round || undefined}><h2>{`Round ${r + 1}`}</h2>{[r * 2, r * 2 + 1].map((i) => { const [w, b] = CUP[i], x = g.res[i]; return <p key={i}><b data-won={x === 'w' || undefined}><bdi>{name(w)}</bdi></b><span dir="ltr">{x ? (x === 'd' ? '½ : ½' : x === 'w' ? '1 : 0' : '0 : 1') : '·'}</span><b data-won={x === 'b' || undefined}><bdi>{name(b)}</bdi></b></p>; })}</div>)}</div>
      {over && g.host && <button className="btn red big" onClick={() => gangDo()?.anew()}><RotateCcw size={18} />Another cup, same four</button>}
      {over && !g.host && <p className="dim">Whoever made the room can start another cup.</p>}
      <button className="link" onClick={leaveGang}>{over || !played ? 'Leave the room' : 'Leave the cup'}</button>
    </section>
  );
}
