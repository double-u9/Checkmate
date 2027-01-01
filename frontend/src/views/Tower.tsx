'use client';
import { Ways } from '@/ui/Ways';
import { Lock, Star, Swords, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { reached, TOWER, type Foe } from '@/core/story';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { isCalm } from '@/lib/settings';
import { progress, useProgress } from '@/lib/train';
import { Piece } from '@/ui/Badge';
import { Match } from './Play';

const newId = () => Date.now().toString(36);
const Stars = ({ n }: { n: number }) => <span className="stars" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((k) => <Star key={k} size={15} data-on={k <= n || undefined} aria-hidden />)}</span>;

export function TowerView({ floor }: { floor?: string }) {
  const { tower } = useProgress(), top = reached(tower);
  const i = TOWER.findIndex((f) => f.id === floor), foe = i >= 0 && i <= top ? TOWER[i] : undefined;
  return foe ? <Floor key={foe.id} foe={foe} i={i} /> : <Climb top={top} tower={tower} />;
}

function Climb({ top, tower }: { top: number; tower: Record<string, number> }) {
  const here = useRef<HTMLLIElement>(null), done = TOWER.every((f) => tower[f.id]);
  const [open, setOpen] = useState<Foe | null>(null);
  // The tower opens where you are, and not at the top.
  useEffect(() => { const t = setTimeout(() => here.current?.scrollIntoView({ block: 'center', behavior: isCalm() ? 'auto' : 'smooth' }), 350); return () => clearTimeout(t); }, []);
  const total = Object.values(tower).reduce((a, b) => a + b, 0);
  return (
    <div className="tower" data-done={done || undefined}>
      <Ways of="play" now="tower" /><header><h1>The Red Tower</h1><p className="lead">{done ? 'The tower is yours. Every floor is open for more stars.' : 'Ten floors, ten opponents, and one king at the top.'}</p><p className="dim">{total} of 30 stars</p></header>
      <ol reversed>
        {[...TOWER].reverse().map((f) => {
          const n = TOWER.indexOf(f), shut = n > top, now = n === top && !done;
          return (
            <li key={f.id} ref={n === top ? here : undefined} data-shut={shut || undefined} data-now={now || undefined} style={{ ['--n' as string]: n }}>
              <button disabled={shut} aria-expanded={open === f} onClick={() => setOpen(open === f ? null : f)}>
                <i className="door-n" aria-hidden>{n + 1}</i>
                <span className="who" aria-hidden><Piece code={f.side === 'w' ? f.piece : f.piece.toUpperCase()} /></span>
                <span className="what"><b>{shut ? 'Locked' : f.name}</b><small>{shut ? 'Win the floor below first.' : f.title}</small>{tower[f.id] ? <Stars n={tower[f.id]} /> : now ? <em>You are here</em> : null}</span>
                {shut && <Lock size={20} aria-hidden />}
              </button>
              {open === f && <div className="tale"><p>{f.tale}</p><p><b>{f.rule}</b></p><button className="btn red big" onClick={() => go(`tower/${f.id}`)}><Swords size={20} />{tower[f.id] ? 'Play again' : 'Enter'}</button></div>}
            </li>
          );
        })}
      </ol>
      <p className="dim">One star for getting through, one for doing it without hints and take-backs, one for an accuracy of 80 or more.</p>
    </div>
  );
}

function Floor({ foe, i }: { foe: Foe; i: number }) {
  const { tower } = useProgress();
  const [id, setId] = useKept<string>(`tower:${foe.id}`, foe.id);
  // The story is told before the first game on a floor, and stays out of the way afterwards.
  const [read, setRead] = useState(!!tower[foe.id]);
  const [seen, setSeen] = useKept(`tower:${foe.id}:read`, false);
  const next = TOWER[i + 1];
  // Coming from the middle of the tower, the page would open half way down.
  useEffect(() => { window.scrollTo(0, 0); }, []);
  if (!read && !seen) return (
    <div className="scene">
      <button className="icon" aria-label="Back to the tower" onClick={() => go('tower')}><X size={22} /></button>
      <div className="scene-foe" aria-hidden><Piece code={foe.side === 'w' ? foe.piece : foe.piece.toUpperCase()} /></div>
      <div className="scene-text"><small>{`Floor ${i + 1}`}</small><h1>{foe.name}</h1><h2>{foe.title}</h2><p>{foe.tale}</p><p><b>{foe.rule}</b></p><button className="btn red big" onClick={() => { setSeen(true); setRead(true); }}>Sit down</button></div>
    </div>
  );
  return <Match key={id} id={`tower-${id}`} side={foe.side} fen={foe.fen} onNew={() => go('tower')} onAgain={() => setId(`${foe.id}-${newId()}`)}
    quest={{ foe, onWon: (s) => progress((p) => ({ tower: { ...p.tower, [foe.id]: Math.max(p.tower[foe.id] ?? 0, s) } })), onUp: () => go(next ? `tower/${next.id}` : 'tower') }} />;
}
