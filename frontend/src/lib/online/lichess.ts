'use client';
/** Real opponents from Lichess, through its public Board API. The player signs in on Lichess's own page and grants one
 *  permission, playing games. The token stays in this browser. https://lichess.org/api */
import type { Colour, Ending, Result } from './duel';
import { replay } from './duel';
import type { Driver, Table } from './table';

const HOST = 'https://lichess.org', TOKEN = 'checkmate.lichess.token', HELD = 'checkmate.lichess.login', CLIENT = 'checkmate-chess-app';
const read = (k: string, s: Storage = localStorage) => { try { return s.getItem(k); } catch { return null; } };
export const token = () => (typeof localStorage === 'undefined' ? null : read(TOKEN));
const url64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const home = () => location.origin + location.pathname;

export async function signIn() {
  const verifier = url64(crypto.getRandomValues(new Uint8Array(48))), state = url64(crypto.getRandomValues(new Uint8Array(12)));
  sessionStorage.setItem(HELD, JSON.stringify({ verifier, state }));
  const dare = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  location.assign(`${HOST}/oauth?${new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: home(), code_challenge_method: 'S256', code_challenge: dare, scope: 'board:play', state })}`);
}
/** Lichess sends the player back with a code in the address. Returns whether this visit was such a return. */
export function returning(): boolean {
  const q = new URLSearchParams(location.search);
  return q.has('state') && (q.has('code') || q.has('error')) && !!read(HELD, sessionStorage);
}
export async function finishSignIn(): Promise<boolean> {
  const q = new URLSearchParams(location.search), held = JSON.parse(read(HELD, sessionStorage) ?? 'null') as { verifier: string; state: string } | null;
  sessionStorage.removeItem(HELD);
  history.replaceState(null, '', `${location.pathname}#/online`); dispatchEvent(new HashChangeEvent('hashchange'));
  if (!held || q.get('state') !== held.state || !q.get('code')) return false;
  const r = await fetch(`${HOST}/api/token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code')!, code_verifier: held.verifier, redirect_uri: home(), client_id: CLIENT }) });
  if (!r.ok) return false;
  localStorage.setItem(TOKEN, ((await r.json()) as { access_token: string }).access_token);
  return true;
}
export async function signOut() { const t = token(); localStorage.removeItem(TOKEN); if (t) await fetch(`${HOST}/api/token`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } }).catch(() => undefined); }

export class LichessError extends Error { status: number; constructor(m: string, status = 0) { super(m); this.status = status; } }
async function call(path: string, body?: Record<string, string>, signal?: AbortSignal, method = body ? 'POST' : 'GET'): Promise<Response> {
  let r: Response;
  try { r = await fetch(HOST + path, { method, signal, headers: { Authorization: `Bearer ${token()}` }, ...(body && Object.keys(body).length ? { body: new URLSearchParams(body) } : {}) }); }
  catch (e) { if (signal?.aborted) throw e; throw new LichessError('Lichess could not be reached. Check your connection.'); }
  if (r.status === 401) { localStorage.removeItem(TOKEN); throw new LichessError('Lichess signed you out. Sign in again.', 401); }
  if (r.status === 429) throw new LichessError('Lichess asks for a pause. Try again in a minute.', 429);
  if (!r.ok) { const e = await r.json().catch(() => null) as { error?: unknown } | null; throw new LichessError(typeof e?.error === 'string' ? e.error : 'Lichess did not accept that.', r.status); }
  return r;
}
const post = (path: string, body: Record<string, string> = {}) => call(path, body, undefined, 'POST');
async function lines(path: string, on: (v: Record<string, never>) => void, signal: AbortSignal) {
  await rows(await call(path, undefined, signal), on);
}
async function rows(r: Response, on: (v: Record<string, never>) => void) {
  const reader = r.body!.pipeThrough(new TextDecoderStream()).getReader();
  for (let rest = ''; ;) {
    const { done, value } = await reader.read(); if (done) return;
    const parts = (rest + value).split('\n'); rest = parts.pop()!;
    for (const p of parts) if (p.trim()) on(JSON.parse(p));
  }
}
/** Keeps a stream open through dropped connections. */
function hold(path: string, on: (v: Record<string, never>) => void, onLink: (ok: boolean, e?: unknown) => void, done: () => boolean) {
  const stop = new AbortController();
  void (async () => {
    while (!stop.signal.aborted && !done()) {
      let pause = 1_500;
      try { onLink(true); await lines(path, on, stop.signal); }
      catch (e) { if (stop.signal.aborted) return; onLink(false, e); const s = e instanceof LichessError ? e.status : 0; if (s === 401 || s === 404) return; pause = s === 429 ? 61_000 : 3_000; }
      if (!done()) await new Promise((r) => setTimeout(r, pause));
    }
  })();
  return () => stop.abort();
}

export interface Me { name: string; ratings: Record<string, number> }
export async function account(): Promise<Me> {
  const a = await (await call('/api/account')).json() as { username: string; perfs?: Record<string, { rating: number }> };
  return { name: a.username, ratings: Object.fromEntries(Object.entries(a.perfs ?? {}).map(([k, v]) => [k, v.rating])) };
}
export interface Found { name: string; title?: string; online?: boolean }
export async function search(term: string, signal: AbortSignal): Promise<Found[]> {
  const r = await fetch(`${HOST}/api/player/autocomplete?${new URLSearchParams({ term, object: 'true' })}`, { signal });
  if (!r.ok) throw new LichessError('The search did not work. Try again.');
  return ((await r.json()) as { result: Found[] }).result.slice(0, 8);
}
export interface Dare { id: string; from: string; rating?: number; clock: string; rated: boolean }
type Event = { type: string; game?: { gameId: string; id?: string; speed: string; variant?: { key: string } }; challenge?: { id: string; challenger: { name: string; rating?: number }; timeControl: { show?: string; type: string }; rated: boolean; variant: { key: string }; direction?: string; destUser?: { name: string } } };
export function events(h: { game: (id: string) => void; dare: (d: Dare) => void; undare: (id: string, refused: boolean) => void; link: (ok: boolean, e?: unknown) => void }, me: string) {
  return hold('/api/stream/event', (v) => {
    const e = v as unknown as Event, c = e.challenge;
    if (e.type === 'gameStart' && e.game && e.game.speed !== 'correspondence' && (e.game.variant?.key ?? 'standard') === 'standard') h.game(e.game.gameId ?? e.game.id);
    if (e.type === 'challenge' && c && c.variant.key === 'standard' && c.challenger.name !== me) h.dare({ id: c.id, from: c.challenger.name, rating: c.challenger.rating, clock: c.timeControl.show ?? 'No clock', rated: c.rated });
    if ((e.type === 'challengeCanceled' || e.type === 'challengeDeclined') && c) h.undare(c.id, e.type === 'challengeDeclined');
  }, h.link, () => !token());
}
export const answer = (id: string, yes: boolean) => post(`/api/challenge/${id}/${yes ? 'accept' : 'decline'}`);
let open: AbortController | null = null;
/** The challenge lives as long as this request stays open. `done` tells how it ended. */
export async function dare(user: string, base: number, inc: number, rated: boolean, done: (how: string) => void): Promise<string> {
  open?.abort(); const stop = open = new AbortController();
  const r = await call(`/api/challenge/${encodeURIComponent(user)}`, { 'clock.limit': String(base), 'clock.increment': String(inc), rated: String(rated), color: 'random', variant: 'standard', keepAliveStream: 'true' }, stop.signal);
  return new Promise((yes) => {
    let how = '';
    void rows(r, (v) => { const c = v as { id?: string; challenge?: { id: string }; done?: string }; if (c.done) how = c.done; else yes(c.id ?? c.challenge?.id ?? ''); }).catch(() => undefined).finally(() => { if (!stop.signal.aborted) { yes(''); done(how); } });
  });
}
export const undare = (id: string) => { open?.abort(); return post(`/api/challenge/${id}/cancel`); };
/** The search lasts as long as this request stays open. */
export async function seek(base: number, inc: number, rated: boolean, signal: AbortSignal) {
  const r = await call('/api/board/seek', { time: String(base / 60), increment: String(inc), rated: String(rated), variant: 'standard' }, signal);
  const reader = r.body?.getReader(); while (reader && !(await reader.read()).done) { /* kept open */ }
}

interface Play { moves: string; wtime: number; btime: number; status: string; winner?: 'white' | 'black'; wdraw?: boolean; bdraw?: boolean }
interface Seat { id?: string; name?: string; rating?: number; aiLevel?: number }
type Row = { type: string; white?: Seat; black?: Seat; state?: Play; clock?: { initial: number; increment: number }; gone?: boolean; claimWinInSeconds?: number } & Partial<Play>;
/** Castling can arrive as "king takes rook". The board here speaks of the king's own two steps. */
function plain(line: string[]): string[] {
  const at = line.findIndex((m) => /^(e1[ah]1|e8[ah]8)$/.test(m)); if (at < 0) return line;
  const c = replay(line.slice(0, at)), m = line[at], a = c.get(m.slice(0, 2) as 'e1'), b = c.get(m.slice(2, 4) as 'h1');
  const fixed = a?.type === 'k' && b?.type === 'r' && a.color === b.color ? m.slice(0, 2) + (m[2] === 'h' ? 'g' : 'c') + m[3] : m;
  return [...line.slice(0, at), fixed, ...(fixed === m ? line.slice(at + 1) : plain([...line.slice(0, at), fixed, ...line.slice(at + 1)]).slice(at + 1))];
}
const END: Record<string, Ending> = { mate: 'mate', resign: 'resign', stalemate: 'stalemate', timeout: 'left', outoftime: 'time', draw: 'agreed', aborted: 'aborted', noStart: 'left', insufficientMaterialClaim: 'material' };

export class LichessGame implements Driver {
  private t: Table;
  private stop: () => void;
  private readonly id: string;
  private readonly tell: () => void;
  private readonly again: (user: string, base: number, inc: number) => void;
  constructor(id: string, me: string, tell: () => void, again: (user: string, base: number, inc: number) => void) {
    this.id = id; this.tell = tell; this.again = again;
    this.t = { key: `lichess:${id}`, via: 'lichess', me: 'w', names: { w: { name: me }, b: { name: 'Opponent' } }, line: [], clock: { w: 0, b: 0 }, since: null, base: 0, inc: 0, over: null, offer: null, again: null, away: false, claim: false, connected: false, fault: '', said: {}, url: `${HOST}/${id}` };
    this.stop = hold(`/api/board/game/stream/${id}`, (v) => this.row(v as unknown as Row, me), (connected) => this.set({ connected }), () => !!this.t.over);
  }
  table() { return this.t; }
  private set(p: Partial<Table>) { this.t = { ...this.t, ...p }; this.tell(); }
  private row(r: Row, me: string) {
    if (r.type === 'gameFull') {
      const who = (s?: Seat) => ({ name: s?.name ?? 'Opponent', rating: s?.rating });
      this.set({ me: r.white?.name?.toLowerCase() === me.toLowerCase() ? 'w' : 'b', names: { w: who(r.white), b: who(r.black) }, base: (r.clock?.initial ?? 0) / 1000, inc: (r.clock?.increment ?? 0) / 1000 });
      this.play(r.state!);
    } else if (r.type === 'gameState') this.play(r as Play);
    else if (r.type === 'opponentGone') this.set({ away: !!r.gone, claim: !!r.gone && r.claimWinInSeconds === 0 });
  }
  private play(s: Play) {
    const line = plain(s.moves ? s.moves.split(' ') : []), me = this.t.me, live = s.status === 'started' || s.status === 'created';
    // A move sent a moment ago may not be in this note yet.
    const mine = this.t.line.length === line.length + 1 && line.every((m, i) => m === this.t.line[i]) && this.t.since !== null && Date.now() - this.t.since < 2_000;
    const won: Colour | null = s.winner ? (s.winner === 'white' ? 'w' : 'b') : null;
    let by = END[s.status] ?? 'agreed';
    if (s.status === 'draw') { const c = replay(line); by = c.isThreefoldRepetition() ? 'repetition' : c.isInsufficientMaterial() ? 'material' : c.isDraw() ? 'fifty' : 'agreed'; }
    const over: Result | null = live ? null : { won, by };
    this.set({ line: mine && live ? this.t.line : line, clock: { w: s.wtime, b: s.btime }, since: live && line.length >= 2 ? Date.now() : null, over, offer: over ? null : s[me === 'w' ? 'bdraw' : 'wdraw'] ? 'theirs' : s[me === 'w' ? 'wdraw' : 'bdraw'] ? 'mine' : null, fault: '' });
  }
  private do(what: string) { post(`/api/board/game/${this.id}/${what}`).catch((e: Error) => this.set({ fault: e.message })); }
  move(uci: string) {
    const c = replay(this.t.line), was = this.t;
    if (this.t.over || c.turn() !== this.t.me) return false;
    try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return false; }
    const now = Date.now(), left = was.clock[was.me] - (was.since ? now - was.since : 0);
    this.set({ line: [...was.line, uci], clock: { ...was.clock, [was.me]: left + (was.since ? was.inc * 1000 : 0) }, since: was.line.length ? now : null });
    post(`/api/board/game/${this.id}/move/${uci}`).catch((e: Error) => { if (this.t.line.length === was.line.length + 1) this.set({ line: was.line, clock: was.clock, since: was.since, fault: e.message }); });
    return true;
  }
  resign() { this.do('resign'); } abort() { this.do('abort'); } offer() { this.do('draw/yes'); } decline() { this.do('draw/no'); } claim() { this.do('claim-victory'); }
  rematch() { const foe = this.t.names[this.t.me === 'w' ? 'b' : 'w'].name; this.set({ again: 'mine' }); this.again(foe, this.t.base, this.t.inc); }
  leave() { this.stop(); }
}
