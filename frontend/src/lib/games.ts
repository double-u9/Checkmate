'use client';
/** Getting games in: pasted text, files, links, and the public chess.com and Lichess APIs. */
import { forgetGame, noteGame } from './mine.ts';
import { Chess, validateFen } from 'chess.js';
import type { GameReview, Rating } from '@/core/types';

export interface Game {
  id: string;
  pgn: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  date?: string;
  event?: string;
  plies: number;
  savedAt: number;
  review?: GameReview;
}
export class ImportError extends Error {}

export function fromPgn(text: string): Game {
  const chess = new Chess();
  try { chess.loadPgn(text.trim()); }
  catch (e) {
    const why = e instanceof Error && /Invalid move/.test(e.message) ? ` ${e.message.replace(/\s+/g, ' ')}.` : '';
    throw new ImportError(`This game could not be read.${why} Check that the whole game was copied.`);
  }
  const plies = chess.history().length;
  if (!plies) throw new ImportError('No moves were found in that text.');
  const h = chess.getHeaders();
  const clean = (v?: string | null) => (v && !/^[?.\s-]*$/.test(v) ? v : undefined);
  return {
    id: hash(chess.history().join(' ') + (h.White ?? '') + (h.Black ?? '') + (h.Date ?? '') + (h.FEN ?? '')),
    pgn: chess.pgn(), white: clean(h.White) ?? 'White', black: clean(h.Black) ?? 'Black',
    whiteElo: clean(h.WhiteElo), blackElo: clean(h.BlackElo),
    result: h.Result && h.Result !== '*' ? h.Result : chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : chess.isDraw() ? '1/2-1/2' : '*',
    date: clean(h.Date?.replace(/\.\?\?/g, '')), event: clean(h.Event), plies, savedAt: Date.now(),
  };
}

/** A file may hold many games. A new one starts at a tag that follows moves, or after a result when there are no tags.
 *  Notes in braces may hold brackets and results of their own. */
export function splitPgn(text: string): string[] {
  const games: string[] = [];
  let now: string[] = [], moves = false, note = false;
  const cut = () => { if (moves) games.push(now.join('\n').trim()); now = []; moves = false; };
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (!note && /^\s*\[\s*\w+\s*"/.test(line)) { if (moves) cut(); now.push(line); continue; }
    let rest = '';
    for (const c of line) { if (note) note = c !== '}'; else if (c === '{') note = true; else if (c === ';') break; else rest += c; }
    now.push(line);
    if (/\d+\s*\.|[a-h][1-8]|O-O/.test(rest)) moves = true;
    if (moves && !note && /(1-0|0-1|1\/2-1\/2|\*)\s*$/.test(rest)) cut();
  }
  cut();
  return games;
}

export type Parsed = { kind: 'fen'; fen: string } | { kind: 'games'; games: Game[]; skipped: number };
export function parseText(raw: string): Parsed {
  const text = raw.trim();
  if (!text) throw new ImportError('Paste a game or a position first.');
  if (/^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s|$)/.test(text)) {
    const p = text.split(/\s+/);
    const fen = [p[0], p[1] ?? 'w', p[2] ?? '-', p[3] ?? '-', p[4] ?? '0', p[5] ?? '1'].join(' ');
    const ok = validateFen(fen);
    if (!ok.ok) throw new ImportError(`That position is not legal: ${ok.error?.replace(/^Invalid FEN: /, '')}.`);
    return { kind: 'fen', fen };
  }
  const parts = splitPgn(text);
  const games: Game[] = [];
  let skipped = 0, first: unknown;
  for (const p of parts.length ? parts : [text]) {
    try { games.push(fromPgn(p)); } catch (e) { first ??= e; skipped++; }
  }
  if (!games.length) throw first;
  return { kind: 'games', games, skipped };
}

function hash(s: string): string {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); b = Math.imul(b + s.charCodeAt(i), 0x5bd1e995); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

const PATIENCE = 20_000;
/** Asks a public site. It is given up on after a while, so that nobody waits for ever. */
async function get(url: string, accept?: string, signal?: AbortSignal, patience = PATIENCE): Promise<Response> {
  let r: Response, late = false;
  const stop = new AbortController(), leave = () => stop.abort(new DOMException('Aborted', 'AbortError'));
  const t = setTimeout(() => { late = true; leave(); }, patience);
  signal?.addEventListener('abort', leave, { once: true });
  if (signal?.aborted) leave();
  try { r = await fetch(url, { headers: accept ? { Accept: accept } : undefined, signal: stop.signal }); }
  catch (e) {
    if (late) throw new ImportError('The site did not answer in time. Try again in a moment.');
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ImportError('The site could not be reached. Check your connection, or paste the game instead.');
  } finally { clearTimeout(t); signal?.removeEventListener('abort', leave); }
  if (r.status === 404) throw new ImportError('No player or game was found under that name.');
  if (r.status === 429) throw new ImportError('The site is asking for a pause. Wait a minute and try again.');
  if (!r.ok) throw new ImportError(`The site answered with an error (${r.status}). Try again later, or paste the game.`);
  return r;
}

export type Site = 'chess.com' | 'lichess';
/** What a site gave: the games that could be read, how many could not, and the days they cover. */
export interface Found { games: Game[]; skipped: number; from?: string; to?: string }
export async function fetchGames(site: Site, user: string, max = 30, signal?: AbortSignal, patience?: number): Promise<Found> {
  const name = encodeURIComponent(user.trim().replace(/^@/, ''));
  if (!name) throw new ImportError('Type a username first.');
  const games: Game[] = [];
  let skipped = 0;
  const take = (texts: string[]) => { for (const t of texts) { if (games.length >= max) return; try { games.push(fromPgn(t)); } catch { skipped++; } } };
  if (site === 'lichess') {
    const r = await get(`https://lichess.org/api/games/user/${name}?max=${max}&opening=false&clocks=true&evals=false`, 'application/x-chess-pgn', signal, patience);
    take(splitPgn(await r.text()));
  } else {
    const list = await (await get(`https://api.chess.com/pub/player/${name.toLowerCase()}/games/archives`, undefined, signal, patience)).json() as { archives?: string[] };
    // One file for each month with games, newest last. Someone who plays little needs a longer look back.
    for (const url of (list.archives ?? []).reverse().slice(0, 12)) {
      if (!url.startsWith('https://api.chess.com/pub/player/')) continue;
      const month = await (await get(url, undefined, signal, patience)).json() as { games?: { pgn?: string; rules?: string }[] };
      take((month.games ?? []).filter((g) => g.rules === 'chess' && g.pgn).map((g) => g.pgn!).reverse());
      if (games.length >= max) break;
    }
  }
  if (!games.length) throw new ImportError(skipped ? 'None of the games there could be read.' : 'That player has no standard games to show yet.');
  const days = games.map((g) => g.date).filter((d): d is string => !!d).sort();
  return { games, skipped, from: days[0], to: days[days.length - 1] };
}

/** https://lichess.org/abcdefgh(ijkl)?(/black)? */
export function gameLink(text: string): string | null {
  const m = /^\s*https?:\/\/(?:www\.)?lichess\.org\/([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black))?(?:[#?].*)?\s*$/.exec(text);
  return m ? m[1] : null;
}
export async function fetchLichessGame(id: string): Promise<Game> {
  const r = await get(`https://lichess.org/game/export/${id}?clocks=true&evals=false`, 'application/x-chess-pgn');
  return fromPgn(await r.text());
}

const KEY = 'checkmate.games.v2';
export function loadGames(): Game[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** The games opened in this visit, so that a browser with no storage can still show them. */
const opened = new Map<string, Game>();
/** What became of a save: everything is in, the game without its review, or nothing. */
export type Saved = 'all' | 'plain' | 'none';
/** Keeps the newest games. Reviews are dropped first when the browser runs out of room. */
export function storeGames(games: Game[], id = games[0]?.id): Saved {
  const all = games.slice(0, 40).map((g, i) => (i < 10 ? g : { ...g, review: undefined }));
  for (let keep = 10; keep >= 0; keep -= keep > 2 ? 2 : 1) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all.map((g, i) => (i < keep ? g : { ...g, review: undefined }))));
      return keep === 0 && all.some((g) => g.id === id && g.review) ? 'plain' : 'all';
    } catch { /* no room: drop more reviews */ }
  }
  return 'none';
}
/** A game goes to the top of the list, unless it only got a newer review and keeps its place. */
export function saveGame(game: Game, stay = false): Saved {
  opened.set(game.id, game);
  if (game.review) noteGame(game);
  const all = loadGames();
  if (stay && all.some((g) => g.id === game.id)) return storeGames(all.map((g) => (g.id === game.id ? game : g)), game.id);
  return storeGames([game, ...loadGames().filter((g) => g.id !== game.id)]);
}
export function findGame(id: string) { return opened.get(id) ?? loadGames().find((g) => g.id === id); }
/** Games in which every word turns up: in a name, the date, the event, the result, the opening or a rating. */
export function searchGames(games: Game[], text: string): Game[] {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return games;
  return games.filter((g) => {
    const r = g.review, hay = [g.white, g.black, g.date, g.event, g.result, g.result === '1/2-1/2' ? 'draw تعادل ½' : '', r?.opening?.name, r?.opening?.eco, ...(r ? Object.keys(r.white.counts).filter((k) => r.white.counts[k as Rating] || r.black.counts[k as Rating]) : [])].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
export function removeGame(id: string): boolean {
  opened.delete(id);
  forgetGame(id);
  try { localStorage.setItem(KEY, JSON.stringify(loadGames().filter((g) => g.id !== id))); return true; } catch { return false; }
}

const TOLD = ['White', 'Black', 'WhiteElo', 'BlackElo', 'Result', 'Date', 'Event', 'SetUp', 'FEN'];
/** A link that carries the whole game in its hash, so it needs no server. It holds the moves, the names and the result.
 *  Notes, clocks and other tags stay behind: they make it long, and nobody expects them in there. */
export function gameToLink(game: Game, ply = 0): string {
  const full = new Chess(); full.loadPgn(game.pgn);
  const tags = full.getHeaders(), lean = new Chess(tags.FEN);
  for (const k of TOLD) if (tags[k]) lean.setHeader(k, tags[k]);
  full.history().forEach((m) => lean.move(m));
  let bin = '';
  for (const b of new TextEncoder().encode(lean.pgn())) bin += String.fromCharCode(b);
  return `${location.origin}${location.pathname}#/g/${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}${ply ? `/${ply}` : ''}`;
}
export function gameFromCode(code: string): Game {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return fromPgn(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch { throw new ImportError('This link is incomplete. Ask for it again, or paste the game.'); }
}
