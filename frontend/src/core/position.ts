/** Reading and checking hand-made positions, shared by the editor and the photo reader. */
import { validateFen } from 'chess.js';
import { inCheck, parseBoard } from './board.ts';

export type Squares64 = string[];
/** a8 first, h1 last, '' for empty. */
export const squaresOf = (fen: string): Squares64 => parseBoard(fen);
export function placementOf(b: Squares64): string {
  return Array.from({ length: 8 }, (_, r) => b.slice(r * 8, r * 8 + 8).map((p) => p || '1').join('').replace(/1+/g, (m) => String(m.length))).join('/');
}
/** The castling rights the pieces on their home squares could still have. Whether they do, only the game knows:
 *  a king or a rook may have moved and come back. */
export function castlingOf(b: Squares64): string {
  return [['K', 60, 63, 'K', 'R'], ['Q', 60, 56, 'K', 'R'], ['k', 4, 7, 'k', 'r'], ['q', 4, 0, 'k', 'r']]
    .filter(([, k, r, kp, rp]) => b[k as number] === kp && b[r as number] === rp).map(([c]) => c).join('') || '-';
}
/** No right to castle is assumed. A right that the pieces no longer allow is left out. */
export function fenOf(b: Squares64, turn: 'w' | 'b', castling = ''): string {
  castling = [...castlingOf(b)].filter((c) => castling.includes(c)).join('') || '-';
  return `${placementOf(b)} ${turn} ${castling} - 0 1`;
}
/** What is wrong with a position, in words, or null when it can be played. Nothing is added or guessed. */
export function problemWith(b: Squares64, turn: 'w' | 'b'): string | null {
  const count = (p: string) => b.filter((x) => x === p).length;
  if (count('K') !== 1) return count('K') ? 'There is more than one white king.' : 'The white king is missing.';
  if (count('k') !== 1) return count('k') ? 'There is more than one black king.' : 'The black king is missing.';
  if ([...b.slice(0, 8), ...b.slice(56)].some((p) => p.toLowerCase() === 'p')) return 'A pawn cannot stand on the first or last rank.';
  if (count('P') > 8 || count('p') > 8) return 'One side has more than eight pawns.';
  if (inCheck(b, turn === 'w' ? 'b' : 'w')) return `${turn === 'w' ? 'Black' : 'White'} is in check, so it must be ${turn === 'w' ? 'Black' : 'White'} to move.`;
  const v = validateFen(fenOf(b, turn));
  return v.ok ? null : 'This position cannot happen in a game.';
}
