import type { GameReview } from '@/core/types';
import { RATINGS } from '@/core/types';
import type { Game } from '@/lib/games';
import { RATING_LABEL } from './art';
import { Badge } from './Badge';

export function Report({ game, review, onJump }: { game: Game; review: GameReview; onJump: (rating: string, side: 'w' | 'b') => void }) {
  return (
    <section className="report" aria-label="Report">
      <div className="acc">
        <div data-side="w"><span>{game.white}</span><b>{review.white.accuracy.toFixed(1)}</b><small>accuracy</small></div>
        <div data-side="b"><span>{game.black}</span><b>{review.black.accuracy.toFixed(1)}</b><small>accuracy</small></div>
      </div>
      <table>
        <thead><tr><th scope="col" className="sr">White</th><th scope="col" className="sr">Rating</th><th scope="col" className="sr">Black</th></tr></thead>
        <tbody>
          {RATINGS.map((r) => {
            const w = review.white.counts[r], b = review.black.counts[r];
            return (
              <tr key={r} data-empty={(!w && !b) || undefined}>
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
