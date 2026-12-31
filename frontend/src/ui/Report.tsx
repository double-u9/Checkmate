import { useEffect, useState } from 'react';
import type { GameReview } from '@/core/types';
import { RATINGS } from '@/core/types';
import { digest, strength } from '@/core/me';
import type { Game } from '@/lib/games';
import { RATING_LABEL } from './art';
import { Badge } from './Badge';
import { isCalm } from '@/lib/settings';

/** Reviews whose report has already made its entrance. */
const seen = new WeakSet<GameReview>();

/** Counts up to the final number once. Screen readers get the final number only. */
function Count({ to, run }: { to: number; run: boolean }) {
  const [v, setV] = useState(run ? 0 : to);
  useEffect(() => {
    if (!run) return;
    let id = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start - 200) / 1000));
      setV(to * (1 - (1 - t) ** 4));
      if (t < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to, run]);
  return <b><span aria-hidden>{(run ? v : to).toFixed(1)}</span><span className="sr">{to.toFixed(1)}</span></b>;
}

/** What strength the moves of this one game look like. */
function Played({ game, review }: { game: Game; review: GameReview }) {
  const d = digest({ ...game, review }), w = d && strength(d.w), b = d && strength(d.b);
  if (!w || !b) return null;
  return <p className="played-like"><b>{w}</b><span>Played like<small>a rough guess from one game</small></span><b>{b}</b></p>;
}

export function Report({ game, review, onJump }: { game: Game; review: GameReview; onJump: (rating: string, side: 'w' | 'b') => void }) {
  const [fresh] = useState(() => !seen.has(review) && !isCalm());
  useEffect(() => { const t = setTimeout(() => seen.add(review), 1500); return () => clearTimeout(t); }, [review]);
  return (
    <section className="report" data-fresh={fresh || undefined} aria-label="Report">
      <div className="acc">
        <div data-side="w"><span>{game.white}</span><Count to={review.white.accuracy} run={fresh} /><small>accuracy</small></div>
        <div data-side="b"><span>{game.black}</span><Count to={review.black.accuracy} run={fresh} /><small>accuracy</small></div>
      </div>
      <Played game={game} review={review} />
      <table>
        <thead><tr><th scope="col" className="sr">White</th><th scope="col" className="sr">Rating</th><th scope="col" className="sr">Black</th></tr></thead>
        <tbody>
          {RATINGS.map((r, i) => {
            const w = review.white.counts[r], b = review.black.counts[r];
            return (
              <tr key={r} style={{ ['--i' as string]: i }} data-empty={(!w && !b) || undefined}>
                <td>{w ? <button type="button" onClick={() => onJump(r, 'w')} aria-label={`${w} ${RATING_LABEL[r]} for White, show`}>{w}</button> : 0}</td>
                <th scope="row"><Badge rating={r} size={26} /><span>{RATING_LABEL[r]}</span></th>
                <td>{b ? <button type="button" onClick={() => onJump(r, 'b')} aria-label={`${b} ${RATING_LABEL[r]} for Black, show`}>{b}</button> : 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
