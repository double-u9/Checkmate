'use client';
/** Getting games in: pasted text, files, links, and the public chess.com and Lichess APIs. */
import { Chess, validateFen } from 'chess.js';
import type { GameReview } from '@/core/types';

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

/** A file may hold many games; each starts at a tag block that follows moves. */
export function splitPgn(text: string): string[] {
  return text.replace(/\r/g, '').split(/\n(?=\[Event )/).map((s) => s.trim()).filter((s) => /\d+\s*\./.test(s.replace(/\[[^\]]*\]/g, '')) || /[a-h][1-8]/.test(s));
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

async function get(url: string, accept?: string, signal?: AbortSignal): Promise<Response> {
  let r: Response;
  try { r = await fetch(url, { headers: accept ? { Accept: accept } : undefined, signal }); }
  catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ImportError('The site could not be reached. Check your connection, or paste the game instead.');
  }
  if (r.status === 404) throw new ImportError('No player or game was found under that name.');
  if (r.status === 429) throw new ImportError('The site is asking for a pause. Wait a minute and try again.');
  if (!r.ok) throw new ImportError(`The site answered with an error (${r.status}). Try again later, or paste the game.`);
  return r;
}

export type Site = 'chess.com' | 'lichess';
export async function fetchGames(site: Site, user: string, max = 30, signal?: AbortSignal): Promise<Game[]> {
  const name = encodeURIComponent(user.trim().replace(/^@/, ''));
  if (!name) throw new ImportError('Type a username first.');
  let texts: string[] = [];
  if (site === 'lichess') {
    const r = await get(`https://lichess.org/api/games/user/${name}?max=${max}&opening=false&clocks=false&evals=false`, 'application/x-chess-pgn', signal);
    texts = splitPgn(await r.text());
  } else {
    const list = await (await get(`https://api.chess.com/pub/player/${name.toLowerCase()}/games/archives`, undefined, signal)).json() as { archives?: string[] };
    for (const url of (list.archives ?? []).reverse().slice(0, 6)) {
      if (!url.startsWith('https://api.chess.com/pub/player/')) continue;
      const month = await (await get(url, undefined, signal)).json() as { games?: { pgn?: string; rules?: string }[] };
      texts.push(...(month.games ?? []).filter((g) => g.rules === 'chess' && g.pgn).map((g) => g.pgn!).reverse());
      if (texts.length >= max) break;
    }
  }
  const games = texts.slice(0, max).flatMap((t) => { try { return [fromPgn(t)]; } catch { return []; } });
  if (!games.length) throw new ImportError('That player has no standard games to show yet.');
  return games;
}

/** https://lichess.org/abcdefgh(ijkl)?(/black)? */
export function gameLink(text: string): string | null {
  const m = /^\s*https?:\/\/(?:www\.)?lichess\.org\/([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black))?(?:[#?].*)?\s*$/.exec(text);
  return m ? m[1] : null;
}
export async function fetchLichessGame(id: string): Promise<Game> {
  const r = await get(`https://lichess.org/game/export/${id}?clocks=false&evals=false`, 'application/x-chess-pgn');
  return fromPgn(await r.text());
}

const KEY = 'checkmate.games.v2';
export function loadGames(): Game[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Keeps the newest games. Reviews are dropped first when the browser runs out of room. */
export function saveGame(game: Game): void {
  let all = [game, ...loadGames().filter((g) => g.id !== game.id)].slice(0, 40);
  all = all.map((g, i) => (i < 10 ? g : { ...g, review: undefined }));
  for (let keep = 10; keep >= 0; keep -= 2) {
    try { localStorage.setItem(KEY, JSON.stringify(all.map((g, i) => (i < keep ? g : { ...g, review: undefined })))); return; }
    catch { /* no room: drop more reviews */ }
  }
}
export function findGame(id: string) { return loadGames().find((g) => g.id === id); }
export function removeGame(id: string) { try { localStorage.setItem(KEY, JSON.stringify(loadGames().filter((g) => g.id !== id))); } catch { /* storage blocked */ } }

/** A link that carries the whole game in its hash, so it needs no server. */
export function gameToLink(game: Game): string {
  const bytes = new TextEncoder().encode(game.pgn);
  const code = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${location.origin}${location.pathname}#/g/${code}`;
}
export function gameFromCode(code: string): Game {
  try {
    const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
    return fromPgn(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch { throw new ImportError('This link is incomplete. Ask for it again, or paste the game.'); }
}
