/** Chess960: any of 960 back ranks, and castling that works from all of them. The rest of the rules come from chess.js,
 *  which is given the position without castling rights; the rights are kept here, as the files of the rooks. */
import { Chess, type Square } from 'chess.js';
import type { GameMove, Side } from './types.ts';

/** The back rank with this number, by the usual count: 518 is the normal one. */
export function backRank(n: number): string {
  const row = Array<string>(8).fill('');
  const free = () => row.flatMap((p, i) => (p ? [] : [i]));
  row[(n % 4) * 2 + 1] = 'B'; n = Math.floor(n / 4);
  row[(n % 4) * 2] = 'B'; n = Math.floor(n / 4);
  row[free()[n % 6]] = 'Q'; n = Math.floor(n / 6);
  const [a, b] = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]][n], f = free();
  row[f[a]] = 'N'; row[f[b]] = 'N';
  free().forEach((i, k) => { row[i] = 'RKR'[k]; });
  return row.join('');
}

/** `fen` holds no castling rights. `rights` holds the files of the rooks that may castle, white's as capitals. */
export interface Nine { fen: string; rights: string }
export function begin(n: number): Nine {
  const r = backRank(n), files = [...r].flatMap((p, i) => (p === 'R' ? ['ABCDEFGH'[i]] : [])).reverse().join('');
  return { fen: `${r.toLowerCase()}/pppppppp/8/8/8/8/PPPPPPPP/${r} w - - 0 1`, rights: files + files.toLowerCase() };
}
/** For the engine, with the rights in it. */
export const engineFen = (s: Nine) => { const p = s.fen.split(' '); p[2] = s.rights || '-'; return p.join(' '); };
export const nineKey = (s: Nine) => engineFen(s).split(' ').slice(0, 4).join(' ');

const F = 'abcdefgh';
/** A castling move: the king's square, the rook's, and where each of them lands. */
export interface Castle { king: string; rook: string; to: string; rookTo: string; short: boolean }
export function castles(s: Nine): Castle[] {
  const g = new Chess(s.fen), side = g.turn(), foe = side === 'w' ? 'b' : 'w', rank = side === 'w' ? '1' : '8';
  const mine = [...s.rights].filter((c) => (c < 'a') === (side === 'w')).map((c) => c.toLowerCase());
  if (!mine.length || g.inCheck()) return [];
  const king = g.findPiece({ type: 'k', color: side })[0], k = F.indexOf(king[0]);
  return mine.flatMap((file) => {
    const r = F.indexOf(file), short = r > k, to = short ? 6 : 2, rookTo = short ? 5 : 3, rook = file + rank;
    for (let i = Math.min(k, r, to, rookTo); i <= Math.max(k, r, to, rookTo); i++) if (i !== k && i !== r && g.get((F[i] + rank) as Square)) return [];
    // The king steps over no attacked square, and the rook that leaves must not have been its shield.
    const bare = new Chess(s.fen); bare.remove(king as Square); bare.remove(rook as Square);
    for (let i = Math.min(k, to); i <= Math.max(k, to); i++) if (bare.isAttacked((F[i] + rank) as Square, foe)) {
      const shielded = i !== to && !g.isAttacked((F[i] + rank) as Square, foe);
      if (!shielded) return [];
    }
    return [{ king, rook, to: F[to] + rank, rookTo: F[rookTo] + rank, short }];
  });
}

/** Plays a move in the engine's spelling, where castling is written as the king taking its own rook. */
export function step(s: Nine, uci: string, ply = 1): { state: Nine; move: GameMove } | null {
  const from = uci.slice(0, 2), to = uci.slice(2, 4), side = s.fen.split(' ')[1] as Side;
  const c = castles(s).find((x) => x.king === from && x.rook === to);
  let after: string, san: string, extra: Partial<GameMove> = {};
  if (c) {
    const g = new Chess(s.fen); g.remove(c.king as Square); g.remove(c.rook as Square);
    g.put({ type: 'k', color: side }, c.to as Square); g.put({ type: 'r', color: side }, c.rookTo as Square);
    const p = s.fen.split(' ');
    after = [g.fen().split(' ')[0], side === 'w' ? 'b' : 'w', '-', '-', Number(p[4]) + 1, Number(p[5]) + (side === 'b' ? 1 : 0)].join(' ');
    const n = new Chess(after); san = (c.short ? 'O-O' : 'O-O-O') + (n.isCheckmate() ? '#' : n.inCheck() ? '+' : '');
    extra = { piece: 'k', to: c.to };
  } else {
    try { const m = new Chess(s.fen).move({ from, to, promotion: uci[4] }); after = m.after; san = m.san; extra = { piece: m.piece, captured: m.captured, promotion: m.promotion, to: m.to }; }
    catch { return null; }
  }
  const home = side === 'w' ? '1' : '8', gone = (sq: string, w: boolean) => (sq[1] === (w ? '1' : '8') ? (w ? sq[0].toUpperCase() : sq[0]) : '');
  let rights = s.rights;
  if (extra.piece === 'k') rights = [...rights].filter((x) => (x < 'a') !== (side === 'w')).join('');
  if (from[1] === home) rights = rights.replace(gone(from, side === 'w') || '!', '');
  if (extra.captured) rights = rights.replace(gone(to, side !== 'w') || '!', '');
  return { state: { fen: after, rights }, move: { ply, side, san, uci, from, to, before: s.fen, after, piece: 'k', ...extra } };
}

export interface Nined { states: Nine[]; moves: GameMove[]; over?: 'mate' | 'stalemate' | 'repetition' | 'material' | 'fifty' }
export function playOut(n: number, line: string[]): Nined {
  const states = [begin(n)], moves: GameMove[] = [];
  for (const uci of line) { const r = step(states[states.length - 1], uci, moves.length + 1); if (!r) break; states.push(r.state); moves.push(r.move); }
  const s = states[states.length - 1], g = new Chess(s.fen), key = nineKey(s);
  const over = g.isCheckmate() ? 'mate' : g.isStalemate() && !castles(s).length ? 'stalemate' : g.isInsufficientMaterial() ? 'material'
    : states.filter((x) => nineKey(x) === key).length >= 3 ? 'repetition' : Number(s.fen.split(' ')[4]) >= 100 ? 'fifty' : undefined;
  return { states, moves, over };
}

/** The game as text that other programs read. */
export function ninePgn(n: number, moves: GameMove[], tags: Record<string, string>): string {
  const all: Record<string, string> = { ...tags, Variant: 'Chess960', SetUp: '1', FEN: engineFen(begin(n)) };
  const body = moves.map((m, i) => (i % 2 ? m.san : `${i / 2 + 1}. ${m.san}`)).join(' ');
  return Object.entries(all).map(([k, v]) => `[${k} "${v}"]`).join('\n') + `\n\n${body}${body ? ' ' : ''}${tags.Result ?? '*'}\n`;
}
