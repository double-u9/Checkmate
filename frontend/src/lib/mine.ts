'use client';
/** The digests of your reviewed games. They outlive the reviews, which take a thousand times the room. */
import { digest, type Digest } from '../core/me.ts';
import type { Game } from './games';

const KEY = 'checkmate.me.v1', MOST = 400;
function read(): Digest[] { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function write(all: Digest[]) {
  // With no room left the oldest half goes, rather than the newest game.
  for (let n = MOST; n >= 10; n = Math.floor(n / 2)) { try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, n))); return; } catch { /* try fewer */ } }
}
/** Never stands in the way of saving the game itself. */
export function noteGame(g: Game) { try { note(g); } catch { /* the sums miss one game */ } }
function note(g: Game) {
  const all = read(), had = all.find((d) => d.id === g.id);
  const d = digest(g);
  // Opening a reviewed game again changes nothing. A review brought up to date keeps its day and gets its new numbers.
  if (had && JSON.stringify(had) === JSON.stringify(d)) return;
  if (d) write([d, ...all.filter((x) => x.id !== d.id)]);
}
export function forgetGame(id: string) { const all = read(); if (all.some((d) => d.id === id)) write(all.filter((d) => d.id !== id)); }
/** Every digest, with those of games that were reviewed before there were digests. */
export function allDigests(games: Game[]): Digest[] {
  const all = read(), missing = games.filter((g) => g.review && !all.some((d) => d.id === g.id)).map(digest).filter((d): d is Digest => !!d);
  if (missing.length) write([...all, ...missing].sort((a, b) => b.at - a.at));
  return [...all, ...missing];
}
