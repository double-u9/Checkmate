/** Where a game of yours left the lines you learned, by your own move. */
import type { Repertoire } from './repertoire.ts';
import type { Side } from './types.ts';

export interface Strayed { at: number; played: string; line: string[]; right: string }
export function strayed(rep: Pick<Repertoire, 'side' | 'lines'>, moves: string[], side: Side): Strayed | null {
  if (side !== rep.side) return null;
  let on = rep.lines;
  for (let i = 0; i < moves.length; i++) {
    const next = on.filter((l) => l.moves[i] === moves[i]);
    if (next.length) { on = next; continue; }
    const own = (i % 2 === 0) === (side === 'w'), here = on.find((l) => l.moves[i]);
    // The first moves have to be the ones of this opening, or the game is simply another opening.
    return own && here && i >= 4 ? { at: i, played: moves[i], line: here.moves.slice(0, i), right: here.moves[i] } : null;
  }
  return null;
}
