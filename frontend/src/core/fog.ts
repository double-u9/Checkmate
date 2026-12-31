/** Fog of war: you see your own pieces, every square that they could reach, and a piece that gives you check. */
import { attackersOf, attacks, idx, name, parseBoard, sideOf } from './board.ts';
import type { Side } from './types.ts';

export function seen(fen: string, side: Side): Set<string> {
  const b = parseBoard(fen), out = new Set<string>(), up = side === 'w' ? -8 : 8;
  b.forEach((p, i) => {
    if (!p || sideOf(p) !== side) return;
    out.add(name(i)); attacks(b, i).forEach((t) => out.add(name(t)));
    if (p.toLowerCase() === 'p') {
      const one = i + up; if (one < 0 || one > 63) return;
      out.add(name(one));
      if (!b[one] && Math.floor(i / 8) === (side === 'w' ? 6 : 1)) out.add(name(one + up));
    }
    if (p.toLowerCase() === 'k') attackersOf(b, i, side === 'w' ? 'b' : 'w').forEach((t) => out.add(name(t)));
  });
  const ep = fen.split(' ')[3];
  // The pawn that can be taken in passing stands beside the square, not on it.
  if (ep !== '-' && fen.split(' ')[1] === side && out.has(ep)) out.add(name(idx(ep) - up));
  return out;
}
