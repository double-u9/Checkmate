'use client';
import { useMemo } from 'react';
import type { ReviewedMove } from '@/core/types';
import { alike } from '@/lib/alike';
import { go } from '@/lib/route';
import { Board } from '@/ui/Board';

/** The famous game that yours resembled the longest, and what the master did where the two part. */
export function Alike({ moves, onPick }: { moves: ReviewedMove[]; onPick: (ply: number) => void }) {
  const near = useMemo(() => alike(moves, 'same'), [moves]);
  if (!near?.next) return null;
  const { m, plies, next } = near, white = plies % 2 === 0, who = white ? m.white : m.black, yours = moves[plies], full = Math.ceil(plies / 2);
  return (
    <section className="alike" aria-labelledby="alike-h">
      <h2 id="alike-h">The same road as a master</h2>
      <div><Board fen={next.after} flipped={!white} last={next} label={`The position from ${m.title}`} />
        <div><h3>{`${m.title}, ${m.year}`}</h3>
          <p><bdi>{m.white}</bdi> – <bdi>{m.black}</bdi></p>
          <p>{full === 1 ? 'The two games are the same for one move.' : `The two games are the same for ${full} moves.`}</p>
          <p>{`${who} went on with ${next.san}.`}</p>{yours && <p>{`Your game went on with ${yours.san}.`}</p>}
          <div className="row"><button className="btn" onClick={() => onPick(Math.min(plies + 1, moves.length))}>Show where they part</button><button className="btn" onClick={() => go(`train/master/${m.id}`)}>Play through that game</button></div></div></div>
    </section>
  );
}
