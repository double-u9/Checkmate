'use client';
import { useEffect, useRef, useState } from 'react';
import { RATINGS, type Rating } from '@/core/types';
import { playRating } from '@/lib/sound';
import { Badge } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { RATING_LABEL } from '@/ui/art';

/** One small scene for each rating. They show how a rating lands, not a position to study. */
const SCENE: Record<Rating, { from: string; to: string; a: string; b: string; says: string }> = {
  brilliant: { from: 'd1', to: 'd5', a: '8/8/2p1p3/3p4/8/8/8/3Q4', b: '8/8/2p1p3/3Q4/8/8/8/8', says: 'You give up a piece, and it works.' },
  great: { from: 'a4', to: 'e4', a: '8/8/8/8/R3n3/8/8/8', b: '8/8/8/8/4R3/8/8/8', says: 'The only good move, and you found it.' },
  best: { from: 'b1', to: 'e4', a: '8/8/8/8/8/8/8/1B6', b: '8/8/8/8/4B3/8/8/8', says: 'The engine would play the same.' },
  excellent: { from: 'f3', to: 'd4', a: '8/8/8/8/8/5N2/8/8', b: '8/8/8/8/3N4/8/8/8', says: 'As good as the best, or a hair away.' },
  good: { from: 'e3', to: 'e4', a: '8/8/8/8/8/4P3/8/8', b: '8/8/8/8/4P3/8/8/8', says: 'Solid. There was a little more.' },
  book: { from: 'e2', to: 'e4', a: '8/8/8/8/8/8/4P3/8', b: '8/8/8/8/4P3/8/8/8', says: 'A known opening move.' },
  forced: { from: 'd5', to: 'e4', a: '8/8/8/3k4/8/8/8/8', b: '8/8/8/8/4k3/8/8/8', says: 'Nothing else would do.' },
  tricky: { from: 'c3', to: 'd5', a: '8/8/8/8/8/2N5/8/8', b: '8/8/8/3N4/8/8/8/8', says: 'Not the best, but it sets a trap.' },
  inaccuracy: { from: 'b7', to: 'e4', a: '8/1b6/8/8/8/8/8/8', b: '8/8/8/8/4b3/8/8/8', says: 'A small slip.' },
  mistake: { from: 'e8', to: 'e5', a: '4r3/8/8/8/8/8/8/8', b: '8/8/8/4r3/8/8/8/8', says: 'This one costs you.' },
  miss: { from: 'g8', to: 'd5', a: '6b1/8/8/8/8/8/8/8', b: '8/8/8/3b4/8/8/8/8', says: 'The win was there, and it got away.' },
  blunder: { from: 'd8', to: 'd4', a: '3q4/8/8/8/8/8/8/8', b: '8/8/8/8/3q4/8/8/8', says: 'The game may turn on this move.' },
};

export function Ratings() {
  const [show, setShow] = useState<{ rating: Rating; run: number }>({ rating: 'brilliant', run: 0 });
  const [landed, setLanded] = useState(true);
  const [auto, setAuto] = useState(false);
  const box = useRef<HTMLElement>(null);
  const start = (rating: Rating) => { setLanded(false); setShow((s) => ({ rating, run: s.run + 1 })); };

  // Plays through the twelve while it is on screen, until someone picks one.
  const touched = useRef(false);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const eye = new IntersectionObserver(([e]) => setAuto(e.isIntersecting && !touched.current), { threshold: 0.5 });
    eye.observe(box.current!);
    return () => eye.disconnect();
  }, []);
  useEffect(() => {
    if (landed) return;
    const t = setTimeout(() => { setLanded(true); if (touched.current) playRating(show.rating); }, 520);
    return () => clearTimeout(t);
  }, [landed, show]);
  useEffect(() => {
    if (!auto || !landed) return;
    const t = setTimeout(() => start(RATINGS[(RATINGS.indexOf(show.rating) + 1) % RATINGS.length]), show.run ? 2100 : 700);
    return () => clearTimeout(t);
  }, [auto, landed, show]);

  const s = SCENE[show.rating];
  return (
    <section className="shelf twelve" ref={box}>
      <div className="twelve-stage" aria-hidden>
        <div><Board key={show.run} fen={`${landed ? s.b : s.a} w - - 0 1`} last={landed ? s : null} badge={landed ? { square: s.to, rating: show.rating } : null} /></div>
      </div>
      <div className="twelve-text">
        <h2>Twelve ways a move can land</h2>
        <p className="says" key={show.rating}><b>{RATING_LABEL[show.rating]}</b><span>{s.says}</span></p>
        <ul>
          {RATINGS.map((r) => (
            <li key={r}><button type="button" aria-pressed={r === show.rating} onClick={() => { touched.current = true; setAuto(false); start(r); }}><Badge rating={r} size={34} /><span>{RATING_LABEL[r]}</span></button></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
