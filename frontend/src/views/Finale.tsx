'use client';
import { Star } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseBoard } from '@/core/board';
import type { ReviewedMove, Side } from '@/core/types';
import { isArabic, tr } from '@/i18n';
import { playFinale } from '@/lib/sound';
import { isCalm, useSettings } from '@/lib/settings';
import { RATING_LABEL } from '@/ui/art';
import { Badge, Piece } from '@/ui/Badge';
import { SlowMate, type LastMove } from '@/ui/SlowMate';

export type Outcome = 'win' | 'loss' | 'draw';
interface Props {
  outcome: Outcome;
  /** How it ended, in a sentence. */
  how: string;
  fen: string;
  side: Side;
  flipped: boolean;
  rated: ReviewedMove[];
  /** The board on the screen, which the scene takes over. */
  over: () => DOMRect | undefined;
  /** Another heading than win, loss or draw. */
  title?: string;
  /** In the story: the last words of the opponent, the stars, and the way up. */
  quest?: { says: string; stars: number; onUp?: () => void };
  /** The move that gave mate, for the slow replay. */
  mate?: LastMove;
  onReview: () => void; look?: string;
  onAgain: () => void; again?: string;
  onClose: () => void;
}
const TITLE: Record<Outcome, string> = { win: 'You win', loss: 'You lost', draw: 'A draw' };
const SHOW = ['brilliant', 'great', 'best', 'excellent', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder'] as const;

/** The end of a game against the engine. A win sends a shock wave out from the fallen king and throws the enemy
 *  off the board. A loss puts out the lights until only your king is lit. A draw cuts the board in two equal halves. */
export function Finale({ outcome, how, fen, side, flipped, rated, over, title, quest, mate, onReview, look = 'Review this game', onAgain, again = 'Play again', onClose }: Props) {
  const { theme } = useSettings();
  const [box] = useState(() => { const r = over(); return r ? { left: r.left, top: r.top, width: r.width } : { left: 0, top: 60, width: Math.min(innerWidth, innerHeight) }; });
  const calm = useMemo(() => isCalm(), []);
  const [slow, setSlow] = useState(false);
  const [told, setTold] = useState(calm);
  const first = useRef<HTMLButtonElement>(null), dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    playFinale(outcome);
    const was = document.activeElement as HTMLElement | null, page = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => setTold(true), outcome === 'loss' ? 2700 : outcome === 'win' ? 2300 : 1700);
    return () => { clearTimeout(t); document.body.style.overflow = page; was?.focus?.(); };
  }, [outcome]);
  useEffect(() => { (told ? first.current : dialog.current)?.focus(); }, [told]);

  const loser: Side = outcome === 'win' ? (side === 'w' ? 'b' : 'w') : side;
  const cells = useMemo(() => {
    const men = parseBoard(fen), king = men.indexOf(loser === 'w' ? 'K' : 'k');
    const turn = (i: number) => (flipped ? 63 - i : i);
    const kx = turn(king) % 8, ky = Math.floor(turn(king) / 8);
    return men.map((code, i) => {
      const at = turn(i), x = at % 8, y = Math.floor(at / 8), dx = x - kx, dy = y - ky, far = Math.hypot(dx, dy) || 0.6;
      const own = code ? (code < 'a' ? 'w' : 'b') === loser : false, chance = ((i * 73 + 29) % 97) / 97;
      return { code, i, x, y, dark: (Math.floor(i / 8) + (i % 8)) % 2 === 1, king: i === king, own, far,
        vars: { '--x': x, '--y': y, '--far': far, '--near': Math.max(0, 8 - far), '--fx': `${(dx / far) * (420 + chance * 500)}%`, '--fy': `${(dy / far) * (300 + chance * 300) - 340}%`, '--spin': `${(chance - 0.5) * 1100}deg`, '--n': (x + y) % 8 } as React.CSSProperties };
    });
  }, [fen, loser, flipped]);
  const board = (half?: string) => (
    <div className={`fin-board ${half ?? ''}`}>
      {cells.map((c) => <i key={c.i} className="fin-sq" data-dark={c.dark || undefined} data-king={c.king || undefined} style={c.vars} />)}
      {cells.map((c) => c.code && <span key={c.i} className="fin-man" data-own={c.own || undefined} data-king={c.king || undefined} style={c.vars}><Piece code={c.code} /></span>)}
    </div>
  );

  const name = title ?? TITLE[outcome];
  const counts = SHOW.map((r) => [r, rated.filter((m) => m.rating === r).length] as const).filter(([, n]) => n);
  const accuracy = rated.length ? rated.reduce((a, m) => a + m.accuracy, 0) / rated.length : 0;
  const worst = [...rated].sort((a, b) => b.loss - a.loss)[0];
  const pride = rated.find((m) => m.rating === 'brilliant') ?? rated.find((m) => m.rating === 'great');
  const story = outcome === 'win' ? pride : worst && worst.loss >= 10 ? worst : undefined;
  return (
    <div className="finale" data-out={outcome} data-theme={theme} data-told={told || undefined} role="dialog" aria-modal="true" aria-label={`${TITLE[outcome]}. ${how}`} tabIndex={-1} ref={dialog}
      onClick={() => !told && setTold(true)}
      onKeyDown={(e) => {
        if (slow) return;
        if (e.key === 'Escape') onClose();
        else if (!told && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setTold(true); }
        else if (e.key === 'Tab') {
          const all = [...dialog.current!.querySelectorAll('button')], end = e.shiftKey ? all[0] : all[all.length - 1];
          if (!all.length || document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0])?.focus(); }
        }
      }}>
      <div className="fin-scene" aria-hidden style={{ left: box.left, top: box.top, width: box.width, height: box.width, fontSize: box.width / 8 }}>
        {outcome === 'draw' ? <>{board('half-a')}{board('half-b')}</> : board()}
        {outcome === 'win' && <i className="fin-ring" style={cells.find((c) => c.king)?.vars} />}
      </div>
      {outcome === 'win' && <div className="fin-chips" aria-hidden>{Array.from({ length: 30 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 5) % 100}%`, ['--t' as string]: `${2.2 + ((i * 13) % 10) / 5}s`, ['--w' as string]: `${(i * 7) % 12 / 6}s`, ['--s' as string]: `${8 + (i * 5) % 12}px`, ['--r' as string]: `${(i % 2 ? 1 : -1) * (300 + i * 20)}deg` }} />)}</div>}
      {slow && mate && <SlowMate move={mate} flipped={flipped} onClose={() => setSlow(false)} />}
      {told && (
        <div className="fin-card">
          <div className="fin-king" aria-hidden><Piece code={side === 'w' ? 'K' : 'k'} />{outcome === 'draw' && <Piece code={side === 'w' ? 'k' : 'K'} />}</div>
          <h2>{(isArabic() ? [tr(name)] : name.split('')).map((c, i) => <span key={i} style={{ ['--i' as string]: i }}>{c === ' ' ? '\u00a0' : c}</span>)}</h2>
          {quest && quest.stars > 0 && <p className="fin-stars" aria-label={`${quest.stars} of 3 stars`}>{[1, 2, 3].map((n) => <Star key={n} size={34} data-on={n <= quest.stars || undefined} style={{ ['--i' as string]: n }} aria-hidden />)}</p>}
          <p className="fin-how">{how}</p>
          {quest && <p className="fin-says">{quest.says}</p>}
          {rated.length > 0 && <div className="fin-stats"><b>{accuracy.toFixed(0)}<small>Your accuracy</small></b>{counts.map(([r, n]) => <span key={r} title={RATING_LABEL[r]}><Badge rating={r} size={26} label />{n}</span>)}</div>}
          {story && <p className="fin-story"><Badge rating={story.rating} size={30} /><span><b>{`${outcome === 'win' ? 'Your finest move' : 'Where it slipped'}: ${story.before.split(' ')[5]}${story.side === 'w' ? '.' : '…'} ${story.san}`}</b>{story.explanation}</span></p>}
          <div className="fin-row">{quest?.onUp ? <button ref={first} className="btn red big" onClick={quest.onUp}>Up the stairs</button> : null}<button ref={quest?.onUp ? undefined : first} className={`btn big${quest?.onUp ? '' : ' red'}`} onClick={onReview}>{look}</button><button className="btn big" onClick={onAgain}>{again}</button></div>
          <div className="fin-links">{mate && !calm && <button className="link" onClick={() => setSlow(true)}>The mate, slowly</button>}<button className="link" onClick={onClose}>See the final position</button></div>
        </div>
      )}
    </div>
  );
}
