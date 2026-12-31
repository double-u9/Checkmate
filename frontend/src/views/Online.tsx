'use client';
import { CalendarDays, Check, Copy, Link2, LogOut, Radar, Search, Send, Share2, Swords } from 'lucide-react';
import { useEffect, useState } from 'react';
import { tr } from '@/i18n';
import { go } from '@/lib/route';
import { search, signIn, type Found } from '@/lib/online/lichess';
import { ask, cancel, enter, inviteDaily, isDaily, openDaily, leaveTable, seat, STAKES, stakeIn, watchGame, invite, join, joinGang, gangIn, makeGang, lichessAsk, lichessOff, linkOf, rename, reply, settleName, startLichessSeek, startSeek, stopSeek, TIMES, unask, useOnline, type Person } from '@/lib/online/online';
import { useKept } from '@/lib/keep';
import { replay } from '@/lib/online/duel';
import { showClock, type Table } from '@/lib/online/table';
import { MiniBoard } from './MiniBoard';
import { Piece } from '@/ui/Badge';
import { CupView, Lounge } from './Gang';
import { LiveTable } from './LiveTable';
import '@/app/online.css';

const spotOf = (id: string) => ({ x: parseInt(id.slice(0, 2), 16) % 8, y: parseInt(id.slice(2, 4), 16) % 3 });
const MEN = ['N', 'B', 'R', 'Q', 'P'];

/** The hall: everyone who is here stands on one long board. Your own piece jumps about while it looks for a game. */
function Hall({ people, searching, onPick }: { people: Person[]; searching: boolean; onPick: (p: Person) => void }) {
  const taken = new Set(['3,2', '4,2']);
  const placed = people.slice(0, 14).map((p) => { let { x, y } = spotOf(p.id); for (let i = 0; i < 24 && taken.has(`${x},${y}`); i++) { x = (x + 3) % 8; if (i % 8 === 7) y = (y + 1) % 3; } taken.add(`${x},${y}`); return { p, x, y }; });
  return (
    <div className="hall" data-search={searching || undefined} aria-hidden>
      <div className="hall-floor">
        {Array.from({ length: 32 }, (_, i) => <i key={i} data-dark={(Math.floor(i / 8) + i) % 2 || undefined} style={{ ['--far' as string]: Math.hypot((i % 8) - 3.5, 3 - Math.floor(i / 8)) }} />)}
        {placed.map(({ p, x, y }) => <button key={p.id} tabIndex={-1} className="hall-man" data-busy={p.busy || undefined} data-seek={!!p.tc || undefined} style={{ ['--x' as string]: x, ['--y' as string]: y, ['--d' as string]: `${(x * 7 + y * 5) % 9 / 3}s` }} onClick={() => onPick(p)}><span><Piece code={MEN[parseInt(p.id.slice(4, 6), 16) % 5].toLowerCase()} /></span><small>{p.name}</small></button>)}
        <div className="hall-man me" style={{ ['--x' as string]: 3.5, ['--y' as string]: 3 }}><span><Piece code="N" /></span></div>
      </div>
    </div>
  );
}
const Times = ({ value, onChange, off = [] }: { value: string; onChange: (v: string) => void; off?: string[] }) => (
  <fieldset className="times"><legend>Clock, minutes + seconds per move</legend><div>{TIMES.map((t) => <label key={t} data-off={off.includes(t) || undefined}><input type="radio" name="tc" checked={value === t} disabled={off.includes(t)} onChange={() => onChange(t)} /><span dir="ltr">{t}</span></label>)}</div></fieldset>
);
const NameField = () => {
  const { name } = useOnline();
  return <label className="name-field"><span>Your name at the table</span><input value={name} maxLength={18} dir="auto" autoComplete="nickname" onChange={(e) => rename(e.target.value)} onBlur={settleName} /></label>;
};

function Invite({ code, tc, stake }: { code: string; tc: string; stake: number }) {
  const [done, setDone] = useState(false);
  const link = linkOf(code, stake), text = `${tr('I challenge you to a game of chess. Tap to sit down:')} ${link}`;
  const copy = async () => { try { await navigator.clipboard.writeText(link); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the link can still be selected */ } };
  return (
    <section className="duel-card waiting" aria-live="polite">
      <div className="chairs" aria-hidden><span><Piece code="K" /></span><i /><span className="empty"><Piece code="k" /></span></div>
      <h1>The other seat is waiting</h1>
      <p>Send the link to a friend. The game starts by itself when they sit down, <bdi>{tc}</bdi>.</p>{stake > 0 && <Pot n={stake} />}
      <a className="btn red big" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Send size={20} />Send on WhatsApp</a>
      <div className="row"><button className="btn" onClick={copy}>{done ? <Check size={18} /> : <Copy size={18} />}{done ? 'Copied' : 'Copy the link'}</button>
        {typeof navigator !== 'undefined' && 'share' in navigator && <button className="btn" onClick={() => void navigator.share({ text }).catch(() => undefined)}><Share2 size={18} />Share</button>}</div>
      <input className="code" readOnly dir="ltr" value={link} aria-label="Link to the game" onFocus={(e) => e.target.select()} />
      <p className="dim">You can switch to WhatsApp and come back. Keep this page open.</p>
      <button className="link" onClick={cancel}>Cancel</button>
    </section>
  );
}
function Join({ code }: { code: string }) {
  const { joining, note, up } = useOnline(), stake = stakeIn(code), day = isDaily(code), four = gangIn(code);
  const [late, setLate] = useState(false);
  useEffect(() => { if (!joining) return; const t = setTimeout(() => setLate(true), 15_000); return () => clearTimeout(t); }, [joining]);
  return (
    <section className="duel-card waiting" aria-live="polite">
      <div className="chairs" data-both={!!joining || undefined} aria-hidden><span><Piece code="K" /></span><i /><span className={joining ? '' : 'empty'}><Piece code="k" /></span></div>
      <h1>{joining ? 'Sitting down…' : day ? 'A game at one move a day' : four === '2v2' ? 'Your friends want you for two against two' : four ? 'Your friends want you in their cup' : 'A friend challenges you'}</h1>
      {day && <p>You play White and move first. After that each of you has a day for every move. Nobody has to be here at the same time.</p>}
      {note && <p className="error" role="alert">{note}</p>}
      {stake > 0 && <Pot n={stake} />}
      {!joining && <><NameField /><button className="btn red big" onClick={() => { settleName(); if (four) joinGang(code); else join(code); }}><Swords size={20} />{four ? 'Come in' : 'Sit down and play'}</button><p className="dim">No account needed. Moves travel locked, and your friend never sees your internet address.</p></>}
      {joining && <p>{!up ? 'Connecting…' : late ? 'No answer yet. Your friend must have the page open.' : 'Waiting for your friend.'}</p>}
      <button className="link" onClick={() => { cancel(); go('online'); }}>Not now</button>
    </section>
  );
}
const Pot = ({ n }: { n: number }) => <p className="pot"><b>{n}</b><span>points on the table, just for fun</span></p>;
function Radius({ since, text, onStop }: { since: number; text: string; onStop: () => void }) {
  const [now, setNow] = useState(since);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return <div className="seeking" role="status"><i aria-hidden /><b>{text}</b><time dir="ltr">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</time><button className="btn" onClick={onStop}>Stop</button></div>;
}

export function WatchView({ code }: { code: string }) {
  const o = useOnline();
  useEffect(() => { enter(); if (!o.table || o.table.watching) watchGame(code); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (seat()?.table().watching) leaveTable(); }, []);
  if (o.elsewhere) return <Elsewhere />;
  if (o.table && !o.table.watching) return <Closed />;
  if (o.table) return <LiveTable key={o.table.key} t={o.table} />;
  return <section className="duel-card waiting" aria-live="polite"><div className="chairs" aria-hidden><span className="empty"><Piece code="K" /></span><i /><span className="empty"><Piece code="k" /></span></div><h1>Finding the game</h1><p>{o.up ? 'It shows here as soon as the player who sent the link is online.' : 'Connecting…'}</p></section>;
}
const Elsewhere = () => <div className="notice"><h1>Open in another tab</h1><p>Online play runs in one tab at a time.</p><button className="btn red" onClick={() => enter(true)}>Play here instead</button></div>;

export function OnlineView({ code }: { code?: string }) {
  const o = useOnline();
  const [tc, setTc] = useKept('online:tc', '5+0');
  const [stake, setStake] = useKept('online:stake', 0);
  const [where, setWhere] = useKept<'here' | 'lichess'>('online:where', 'here');
  useEffect(() => { enter(); }, []);
  if (o.elsewhere) return <Elsewhere />;
  if (o.table && !o.table.watching) return <LiveTable key={o.table.key} t={o.table} />;
  if (o.gang) return o.gang.go && !o.gang.full && o.gang.kind === 'cup' ? <CupView g={o.gang} /> : <Lounge g={o.gang} />;
  if (o.invite) return <Invite {...o.invite} />;
  if (code || o.joining) return <Join code={code ?? o.joining!.code} />;
  return (
    <div className="online">
      <header className="online-head"><h1>Play people</h1>
        <p role="status" title={`${o.round}/${o.up}`}>{!o.up ? 'Connecting…' : o.people.length === 0 ? 'You are the first one here.' : `${o.people.length} ${o.people.length === 1 ? 'player is' : 'players are'} here now`}</p></header>
      <Hall people={o.people} searching={!!o.seek || o.lichess.busy} onPick={(p) => !p.busy && !o.out && ask(p, tc, false, stake)} />
      <div className="online-body">
        <fieldset className="pick where"><legend className="sr">Where to play</legend><div>
          {([['here', 'Checkmate'], ['lichess', 'Lichess players']] as const).map(([v, n]) => <label key={v}><input type="radio" name="where" checked={where === v} onChange={() => { stopSeek(); setWhere(v); }} /><span>{n}</span></label>)}
        </div></fieldset>
        {o.note && <p className="error" role="alert">{o.note}</p>}
        {o.out ? <div className="seeking" role="status"><i aria-hidden /><b>{o.seek ? 'Found someone…' : `Waiting for ${o.out.name}`}</b><button className="btn" onClick={unask}>Take it back</button></div>
          : where === 'here' ? <Here tc={tc} setTc={setTc} stake={stake > o.purse ? 0 : stake} setStake={setStake} /> : <Lichess tc={tc} setTc={setTc} />}
      </div>
    </div>
  );
}

function Here({ tc, setTc, stake, setStake }: { tc: string; setTc: (v: string) => void; stake: number; setStake: (n: number) => void }) {
  const o = useOnline();
  const [find, setFind] = useState(''), [link, setLink] = useState('');
  const known = o.people.map((p) => p.id), away = Object.entries(o.foes).filter(([id]) => !known.includes(id)).sort((a, b) => b[1].at - a[1].at);
  const fits = (n: string) => n.toLowerCase().includes(find.trim().toLowerCase());
  const score = (id: string) => { const f = o.foes[id]; return f && <small className="score" aria-label={`Won ${f.w}, lost ${f.l}, drawn ${f.d}`}><b>{f.w}</b> : <b>{f.l}</b>{f.d > 0 && ` (${f.d})`}</small>; };
  const list = o.people.filter((p) => fits(p.name)), gone = away.filter(([, f]) => fits(f.name));
  if (o.seek) return <><Radius since={o.since} text="Looking for an opponent" onStop={stopSeek} /><p className="dim">{o.people.length ? 'You sit down together the moment someone picks the same clock.' : 'Nobody else is here yet. Send a friend a link, or try Lichess players.'}</p></>;
  return (
    <>
      <Times value={tc} onChange={setTc} />
      <Days />
      <div className="go-row"><button className="btn red big" onClick={() => startSeek(tc)}><Radar size={20} />Find an opponent</button><button className="btn big" onClick={() => invite(tc, stake)}><Link2 size={20} />Challenge a friend</button><button className="btn day-btn" onClick={inviteDaily}><CalendarDays size={18} />Play a friend at one move a day</button></div>
      <div className="gang-row"><button onClick={() => { settleName(); makeGang('2v2', tc); }}><span aria-hidden><Piece code="K" /><Piece code="Q" /><i /><Piece code="k" /><Piece code="q" /></span><b>Two against two</b><small>Partners take turns on one board</small></button><button onClick={() => { settleName(); makeGang('cup', tc); }}><span aria-hidden><Piece code="N" /><Piece code="b" /><Piece code="R" /><Piece code="q" /></span><b>A cup for four</b><small>Everyone plays everyone</small></button></div>
      <fieldset className="times stakes"><legend>Points on a game with a friend. You have <bdi>{o.purse}</bdi></legend><div>{STAKES.map((n) => <label key={n} data-off={n > o.purse || undefined}><input type="radio" name="stake" checked={stake === n} disabled={n > o.purse} onChange={() => setStake(n)} /><span>{n || 'None'}</span></label>)}</div></fieldset>
      <NameField />
      <section className="here"><h2>Who is here</h2>
        {(o.people.length > 5 || away.length > 5 || find) && <label className="find"><Search size={18} aria-hidden /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a player" aria-label="Find a player" /></label>}
        <ul>
          {list.map((p) => <li key={p.id}><span className="who"><b dir="auto">{p.name}</b><small dir="ltr">#{p.id.slice(0, 4)}</small></span>{score(p.id)}{p.tc && <small className="wants" dir="ltr">{p.tc}</small>}<button className="btn" disabled={p.busy} onClick={() => ask(p, p.tc ?? tc, false, stake)}>{p.busy ? 'Playing' : 'Challenge'}</button></li>)}
          {gone.map(([id, f]) => <li key={id} data-gone><span className="who"><b dir="auto">{f.name}</b><small>Not here now</small></span>{score(id)}</li>)}
        </ul>
        {!list.length && !gone.length && <p className="dim">{find ? 'No player with that name is here now.' : 'Nobody else is here right now. Send a friend a link, or try Lichess players.'}</p>}
      </section>
      <form className="have-link" onSubmit={(e) => { e.preventDefault(); join(link); }}><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a friend's link" aria-label="Paste a friend's link" dir="ltr" /><button className="btn" disabled={!link.trim()}>Join</button></form>
      <p className="dim">Your name and the clock you pick are public while you are here. Games are locked: only the two players can read them.</p>
    </>
  );
}

function Lichess({ tc, setTc }: { tc: string; setTc: (v: string) => void }) {
  const o = useOnline(), { me, busy } = o.lichess;
  const [rated, setRated] = useState(false), [term, setTerm] = useState(''), [found, setFound] = useState<Found[] | null>(null);
  useEffect(() => {
    if (term.trim().length < 4) return;
    const stop = new AbortController(), t = setTimeout(() => search(term.trim(), stop.signal).then(setFound).catch(() => { if (!stop.signal.aborted) setFound([]); }), 350);
    return () => { clearTimeout(t); stop.abort(); };
  }, [term]);
  if (!o.lichess.in) return (
    <section className="lichess-in"><h2>Real opponents, day and night</h2><p>Sign in with a free Lichess account to be matched with its players, find anyone by name and challenge them, on this board.</p>
      <button className="btn red big" onClick={() => void signIn()}>Sign in with Lichess</button>
      <p className="dim">You sign in on Lichess&apos;s own page. It asks you to allow one thing: playing games. The sign-in stays in this browser, and Lichess&apos;s rules apply there: no engine help.</p></section>
  );
  if (busy) return <Radius since={o.since} text="Looking on Lichess" onStop={stopSeek} />;
  const slow = tc === '10+0' || tc === '15+10';
  return (
    <>
      <div className="lichess-me"><b dir="auto">{me?.name ?? 'Connecting…'}</b>{me?.ratings.rapid && <small>{`Rapid ${me.ratings.rapid}`}</small>}<button className="icon" onClick={lichessOff} aria-label="Sign out of Lichess" title="Sign out of Lichess"><LogOut size={18} /></button></div>
      <Times value={tc === '1+0' ? '3+2' : tc} onChange={setTc} off={['1+0']} />
      <label className="flip"><span>Rated game</span><input type="checkbox" role="switch" checked={rated} onChange={() => setRated(!rated)} /><i aria-hidden /></label>
      <div className="go-row"><button className="btn red big" disabled={!me} onClick={() => { if (!slow) setTc('10+0'); startLichessSeek(slow ? tc : '10+0', rated); }}><Radar size={20} />{slow ? 'Find an opponent' : 'Find an opponent, 10+0'}</button></div>
      {!slow && <p className="dim">Lichess matches strangers from other apps at 10+0 and slower. A player you name can be challenged at 3+2 and up.</p>}
      <section className="here"><h2>Find a Lichess player</h2>
        <label className="find"><Search size={18} aria-hidden /><input type="search" value={term} dir="ltr" onChange={(e) => { setTerm(e.target.value); if (e.target.value.trim().length < 4) setFound(null); }} placeholder="At least 4 letters" aria-label="Find a Lichess player" /></label>
        <ul>{(found ?? []).map((f) => <li key={f.name}><span className="who"><b dir="ltr">{f.title && <em>{f.title} </em>}{f.name}</b></span><button className="btn" onClick={() => void lichessAsk(f.name, tc === '1+0' ? '3+2' : tc, rated)}>Challenge</button></li>)}</ul>
        {found?.length === 0 && <p className="dim">No Lichess player with that name.</p>}
      </section>
    </>
  );
}

const yours = (t: Table) => !t.over && !t.waiting && (t.line.length % 2 ? 'b' : 'w') === t.me;
function Days() {
  const { daily } = useOnline(); const [now] = useState(() => Date.now());
  if (!daily.length) return null;
  const rank = (t: Table) => (yours(t) ? 0 : t.over ? 2 : 1);
  return <section className="days"><h2>One move a day</h2><ul>{[...daily].sort((a, b) => rank(a) - rank(b)).map((t) => { const foe = t.names[t.me === 'w' ? 'b' : 'w'].name, left = t.since ? t.since + t.base * 1000 - now : 0; return <li key={t.key}><button data-mine={yours(t) || undefined} onClick={() => openDaily(t.code!)}><MiniBoard fen={replay(t.line).fen()} flipped={t.me === 'b'} /><b dir="auto">{t.waiting ? 'Waiting for a friend' : foe}</b><small>{t.over ? 'Finished' : t.waiting ? 'Send the link' : yours(t) ? 'Your move' : 'Their move'}{t.since && !t.over ? <bdi> {showClock(Math.max(0, left))}</bdi> : null}</small></button></li>; })}</ul></section>;
}

/** Shown over every section: a challenge that arrives, and the way back to a running game. */
export function OnlineLayer({ here }: { here: boolean }) {
  const o = useOnline(), i = o.inbox, on = !!o.table && !o.table.over && !o.table.watching && !o.table.daily, turns = o.daily.filter((t) => yours(t)).length;
  return (
    <>
      {on && !here && <a className="working-on" style={{ ['--done' as string]: 1 }} href="#/online">Your online game is running. Back to the table</a>}
      {!on && !here && o.gang && !o.gang.full && <a className="working-on" style={{ ['--done' as string]: 1 }} href="#/online">Your friends are in the room. Go back to them</a>}
      {!on && !here && !o.gang && turns > 0 && <a className="working-on" style={{ ['--done' as string]: 1 }} href="#/online">{turns === 1 ? 'It is your move in a daily game' : `It is your move in ${turns} daily games`}</a>}
      {i && !on && <div className="dare" role="alertdialog" aria-label="A challenge"><span aria-hidden><Piece code="n" /></span><div><b>{`${i.from.name} challenges you`}</b><small><bdi>{i.tc}</bdi>{i.stake > 0 && <span>{`, for ${i.stake} points`}</span>}</small></div><button className="btn red" onClick={() => { reply(true); go('online'); }}>Accept</button><button className="btn" onClick={() => reply(false)}>Decline</button></div>}
    </>
  );
}
export function Closed() {
  return <div className="notice"><h1>Finish your game first</h1><p>The engine and the review stay closed while you play a person, so that the game stays fair.</p><a className="btn red" href="#/online">Back to the table</a></div>;
}
