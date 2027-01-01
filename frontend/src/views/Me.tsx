'use client';
import { ArrowRight, CalendarRange, Check, Circle, Download, IdCard, Share2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BADGES, level, mineOf, points, rankOf, sum, week, type Fault, type Mine, type Sum } from '@/core/me';
import { dayOf, players } from '@/core/puzzles';
import { findGame, loadGames } from '@/lib/games';
import { allDigests } from '@/lib/mine';
import { drawPlayer } from '@/lib/player-card';
import { keep } from '@/lib/keep';
import { go } from '@/lib/route';
import { deedsOf } from '@/lib/level';
import { progress, solvedDays, useProgress } from '@/lib/train';
import { Badge, Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { Dialog } from '@/ui/Dialog';
import { useToday } from './Train';

const FAULT: Record<Fault, [string, string, string, string]> = {
  hung: ['A piece was left to be taken', 'Before each move, look at what the other side attacks.', 'train/survival', 'Practise calm looks'],
  mated: ['You let a mate through', 'Learn the patterns from the winning side.', 'train/mate-2', 'Practise mates'],
  missed: ['A win was passed over', 'When something changes, look for checks and captures first.', 'train/race', 'Practise seeing it fast'],
  opening: ['The opening went wrong', 'Look at where your first moves leave the book.', 'scout', 'Scout your own games'],
  endgame: ['The endgame slipped', 'Bring the king out early, and push the free pawn.', 'tower/cold', 'Practise an ending'],
  quiet: ['A quiet move turned the game', 'Ask what your move stops doing, not only what it does.', 'train/mine', 'Practise your own mistakes'],
};
const PHASE = ['Opening', 'Middlegame', 'Endgame'];
const one = (v: number | null) => (v === null ? '–' : v.toFixed(1));

export function MeView() {
  const p = useProgress(), today = useToday();
  const [all] = useState(() => allDigests(loadGames()));
  const names = useMemo(() => players(all.map((d) => ({ id: d.id, white: d.white, black: d.black, review: {} as never }))).filter((n) => n !== 'You'), [all]);
  const mine = useMemo(() => mineOf(all, ['You', ...p.me]), [all, p.me]);
  const s = useMemo(() => sum(mine), [mine]);
  const [now] = useState(() => Date.now());
  const w = useMemo(() => week(mine, now), [mine, now]);
  const days = solvedDays(p), deeds = deedsOf(p, mine, days);
  const pts = points(deeds), l = level(pts), rank = rankOf(l.n), got = BADGES.filter((b) => b.of(deeds) >= b.need);
  const [card, setCard] = useState(false);
  const pick = (n: string) => progress((q) => ({ me: q.me.some((m) => m.toLowerCase() === n.toLowerCase()) ? q.me.filter((m) => m.toLowerCase() !== n.toLowerCase()) : [...q.me, n] }));
  const name = p.me[0] ?? 'You';
  return (
    <div className="me">
      <header className="me-top">
        <span className="me-rank" aria-hidden><Piece code={rank[1]} /></span>
        <div><h1>{name === 'You' ? 'My chess' : name}</h1><p>{rank[0]}<span>{`Level ${l.n}`}</span></p>
          <div className="bar" role="progressbar" aria-label="Way to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(l.part * 100)}><i style={{ width: `${l.part * 100}%` }} /></div>
          <small>{`${l.to - pts} points to level ${l.n + 1}`}</small></div>
        <button className="btn" onClick={() => setCard(true)}><IdCard size={18} />My player card</button>
      </header>
      <Plan s={s} mine={mine} today={today} />
      {names.length > 0 && <fieldset className="names"><legend>Which of these is you?</legend><div className="row">{names.slice(0, 12).map((n) => <button key={n} className="btn" aria-pressed={p.me.some((m) => m.toLowerCase() === n.toLowerCase())} onClick={() => pick(n)}>{n}</button>)}</div></fieldset>}
      {mine.length === 0 ? <div className="empty"><p>{names.length ? 'Mark your name above, and your games are added up here.' : 'Your weak spots show up here after the first game you review. Play one, or bring one in.'}</p><div className="row"><a className="btn red" href="#/play">Play the engine</a><a className="btn" href="#/review">Bring in a game</a></div></div> : <>
        <section aria-labelledby="me-n"><h2 id="me-n">{mine.length === 1 ? 'From one game' : `From ${mine.length} games`}</h2>
          <dl className="me-num"><div><dt>Accuracy</dt><dd>{one(s.acc)}</dd></div><div><dt>You play like</dt><dd>{s.strength ?? '–'}</dd></div><div><dt>Won, drawn, lost</dt><dd className="tri"><span>{s.won}</span><i>-</i><span>{s.drawn}</span><i>-</i><span>{s.lost}</span></dd></div></dl>
          {s.strength && <p className="dim">The strength is a rough guess from your last ten games, not an official rating.</p>}</section>
        <div className="me-two">
          <section aria-labelledby="me-p"><h2 id="me-p">Where you are strong</h2>
            <ul className="phases">{s.phase.map((v, i) => <li key={i} data-weak={i === s.weakest || undefined}><b>{PHASE[i]}</b><span className="bar"><i style={{ width: `${v ?? 0}%` }} /></span><em>{v === null ? '–' : v.toFixed(0)}</em></li>)}</ul>
            {s.weakest >= 0 && (s.phase[s.weakest] ?? 100) < 92 && <p>{['The opening is where you lose the most.', 'The middlegame is where you lose the most.', 'The endgame is where you lose the most.'][s.weakest]}</p>}
            {s.slipped > 0 && <p>{s.slipped === 1 ? 'One won game got away from you.' : `${s.slipped} won games got away from you.`}</p>}
          </section>
          <Heat s={s} />
        </div>
        <section aria-labelledby="me-f"><h2 id="me-f">What keeps costing you games</h2>
          {s.faults.length === 0 ? <p>Nothing stands out yet. Lose a few first.</p> : <ol className="faults">{s.faults.slice(0, 3).map(({ fault, n }) => <li key={fault}><time>{n}</time><div><b>{FAULT[fault][0]}</b><p>{FAULT[fault][1]}</p></div><a className="btn" href={`#/${FAULT[fault][2]}`}>{FAULT[fault][3]}</a></li>)}</ol>}
        </section>
        <a className="door" href="#/year"><CalendarRange size={22} aria-hidden /><span><b>Your chess year</b><small>Every month, your best move and your opening, told in one go</small></span><ArrowRight size={18} aria-hidden /></a>
        <Week w={w} />
        {s.top && <Top m={s.top} />}
      </>}
      <section aria-labelledby="me-b"><h2 id="me-b">{`Badges, ${got.length} of ${BADGES.length}`}</h2>
        <ul className="badges">{BADGES.map((b) => { const v = Math.min(b.need, b.of(deeds)), on = v >= b.need; return <li key={b.id} data-on={on || undefined}><span aria-hidden><Piece code={b.piece} /></span><b>{b.name}</b><small>{b.how}</small>{on ? <em><Check size={16} aria-hidden />Earned</em> : b.need > 1 && <em dir="ltr">{v}/{b.need}</em>}</li>; })}</ul>
      </section>
      {card && <CardSheet onClose={() => setCard(false)} draw={() => drawPlayer({ name, level: l.n, sum: s, badges: got.length, of: BADGES.length, top: s.top })} />}
    </div>
  );
}

/** Ten minutes: the puzzle everyone gets, five for your own weak spot, and one game looked at. */
function Plan({ s, mine, today }: { s: Sum; mine: Mine[]; today: number }) {
  const p = useProgress(), weak = s.faults[0]?.fault, n = p.tally.day === today ? p.tally.n : 0;
  const five = weak ? FAULT[weak] : null, five_ = !five || five[2].startsWith('tower') || five[2] === 'scout' ? (s.weakest === 0 ? 'train/mine' : 'train/survival') : five[2];
  const steps: [boolean, string, string, string][] = [
    [!!p.daily[today], 'The puzzle of the day', 'One minute', 'train/daily'],
    [n >= 5, weak === 'mated' ? 'Five puzzles about mate' : weak === 'missed' ? 'Five quick puzzles' : 'Five puzzles without a hurry', `${Math.min(5, n)} of 5 today`, five_],
    [mine.some((m) => dayOf(new Date(m.g.at)) === today), 'One game, played and looked over', 'The rest of the time', 'play'],
  ];
  const done = steps.filter((x) => x[0]).length;
  return (
    <section className="plan" data-done={done === 3 || undefined} aria-labelledby="me-plan">
      <h2 id="me-plan">{done === 3 ? 'Done for today. Well played.' : 'Your ten minutes today'}</h2>
      <ol>{steps.map(([ok, what, how, to]) => <li key={what} data-ok={ok || undefined}><a href={`#/${to}`}>{ok ? <Check size={24} aria-label="Done" /> : <Circle size={24} aria-label="To do" />}<span><b>{what}</b><small>{how}</small></span></a></li>)}</ol>
    </section>
  );
}

function Heat({ s }: { s: Sum }) {
  const most = Math.max(1, ...Object.values(s.heat)), worst = Object.entries(s.heat).sort((a, b) => b[1] - a[1])[0];
  return (
    <section aria-labelledby="me-h"><h2 id="me-h">Where your pieces fall</h2>
      <div className="heat" role="img" aria-label={worst ? `The most is lost on ${worst[0]}` : 'Nothing lost yet'}>
        {Array.from({ length: 64 }, (_, i) => { const sq = 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8)), v = s.heat[sq] ?? 0; return <i key={sq} data-dark={(i + Math.floor(i / 8)) % 2 || undefined} style={{ ['--v' as string]: v / most }}>{v > 0 && v}</i>; })}
      </div>
      <p className="dim">{worst ? 'Points lost right after a weak move of yours. Your side is at the bottom, whichever colour you had.' : 'You have not lost a piece to a weak move yet.'}</p>
    </section>
  );
}

function Week({ w }: { w: { now: Sum; before: Sum } }) {
  const a = w.now, b = w.before, up = a.acc !== null && b.acc !== null ? a.acc - b.acc : null;
  return (
    <section className="week" aria-labelledby="me-w"><h2 id="me-w">Your last seven days</h2>
      {a.games === 0 ? <p>No game in the last seven days. One is enough to start again.</p> : <ul>
        <li>{`Games looked over: ${a.games}. Won: ${a.won}.`}</li>
        <li>{up === null ? `Your accuracy was ${one(a.acc)}.` : Math.abs(up) < 1 ? `Your accuracy stayed at ${one(a.acc)}.` : up > 0 ? `Your accuracy went up by ${up.toFixed(1)} to ${one(a.acc)}.` : `Your accuracy went down by ${(-up).toFixed(1)} to ${one(a.acc)}.`}</li>
        {a.faults[0] && <li>{`The one thing to work on: ${FAULT[a.faults[0].fault][0]}.`}</li>}
      </ul>}
    </section>
  );
}

function Top({ m }: { m: Mine }) {
  const t = m.half.top!, here = !!findGame(m.g.id);
  return (
    <section className="gem" aria-labelledby="me-t"><h2 id="me-t">The best move of your life</h2>
      <div><Board fen={t.after} flipped={m.side === 'b'} last={t} badge={{ square: t.to, rating: t.rating }} label="The best move of your life" />
        <div><h3><Badge rating={t.rating} size={40} label />{t.san}</h3><p>{`Against ${m.against}`}{m.g.date && m.g.date !== '-' && <><br /><bdi>{m.g.date}</bdi></>}</p>{here && <button className="btn" onClick={() => { keep(`review:${m.g.id}:ply`, t.ply); go(`review/${m.g.id}`); }}>Open that game</button>}</div></div>
    </section>
  );
}

export function CardSheet({ draw, onClose, title = 'My player card' }: { title?: string; draw: () => Promise<Blob>; onClose: () => void }) {
  const [img, setImg] = useState<{ url: string; file: File } | null>(null), [failed, setFailed] = useState(false);
  // The numbers on the card are those from when it was opened.
  const [first] = useState(() => draw);
  useEffect(() => { let url = '', gone = false; first().then((b) => { if (gone) return; url = URL.createObjectURL(b); setImg({ url, file: new File([b], 'checkmate-card.png', { type: 'image/png' }) }); }).catch(() => setFailed(true)); return () => { gone = true; if (url) URL.revokeObjectURL(url); }; }, [first]);
  const send = !!img && typeof navigator.canShare === 'function' && navigator.canShare({ files: [img.file] });
  return (
    <Dialog title={title} onClose={onClose}><div className="share">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="card-frame">{img ? <img src={img.url} alt={title} /> : <p>{failed ? 'The picture could not be drawn in this browser.' : 'Drawing the card…'}</p>}</div>
      <div className="stack">{send && <button className="btn red" onClick={() => navigator.share({ files: [img!.file], title: 'Checkmate' }).catch(() => undefined)}><Share2 size={18} />Send the card</button>}
        <a className={`btn${send ? '' : ' red'}`} href={img?.url} download="checkmate-card.png" aria-disabled={!img}><Download size={18} />Save the card</a></div>
    </div></Dialog>
  );
}
