import { Chess } from 'chess.js';
import { MASTERS, type MasterGame } from '../core/masters.ts';

const spot = (fen: string) => fen.split(' ').slice(0, 3).join(' ');
let known: { m: MasterGame; at: string[]; moves: { san: string; from: string; to: string; after: string }[] }[] | null = null;
const all = () => (known ??= MASTERS.map((m) => { const g = new Chess(), moves = m.moves.split(' ').map((s) => { const v = g.move(s); return { san: v.san, from: v.from, to: v.to, after: v.after }; }); return { m, moves, at: [new Chess().fen(), ...moves.map((v) => v.after)].map(spot) }; }));

/** The master game that stayed with yours the longest, also when the moves came in another order. */
export function alike(moves: { after: string; san: string }[], title = ''): { m: MasterGame; plies: number; theirPly: number; next?: { san: string; from: string; to: string; after: string } } | null {
  let best: ReturnType<typeof alike> = null;
  for (const k of all()) {
    if (title && k.moves.length === moves.length && k.moves.every((v, i) => v.san === moves[i].san)) continue; // the same game
    for (let i = Math.min(moves.length, 40); i > (best?.plies ?? 2); i--) {
      const at = k.at.indexOf(spot(moves[i - 1].after));
      if (at > 0) { best = { m: k.m, plies: i, theirPly: at, next: k.moves[at] }; break; }
    }
  }
  return best;
}
