'use client';
/** The moves of your own games, for everything that learns from how you play. */
import { Chess } from 'chess.js';
import type { Side } from '@/core/types';
import { loadGames } from './games';

export interface OwnGame { id: string; moves: string[]; side: Side; against: string; result: string; fromStart: boolean }
export function myGames(me: string[]): OwnGame[] {
  const names = new Set(['You', ...me].map((n) => n.trim().toLowerCase())), out: OwnGame[] = [];
  for (const g of loadGames()) {
    const side: Side | undefined = names.has(g.white.trim().toLowerCase()) ? 'w' : names.has(g.black.trim().toLowerCase()) ? 'b' : undefined;
    if (!side) continue;
    try { const c = new Chess(); c.loadPgn(g.pgn); out.push({ id: g.id, moves: c.history(), side, against: side === 'w' ? g.black : g.white, result: g.result, fromStart: !c.getHeaders().FEN }); } catch { /* a game that cannot be read teaches nothing */ }
  }
  return out;
}
