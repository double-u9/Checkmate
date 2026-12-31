'use client';
/** Everything online that outlives a screen: who is here, invitations, challenges, the search and the game itself. */
import { useSyncExternalStore } from 'react';
import { keep, recall } from '@/lib/keep';
import { play } from '@/lib/sound';
import { AWAY, Duel, GONE, type Colour, type DuelState, type Snap, type Terms } from './duel';
import * as li from './lichess';
import { hex, Lock, myId, shared, wire, type Note } from './nostr';
import type { Driver, Table } from './table';

export const TIMES = ['1+0', '3+2', '5+0', '10+0', '15+10'];
const FOES = 'checkmate.online.foes';
const LOBBY = 'checkmate-lobby-1', BEAT = 20_000;
export interface Person { id: string; name: string; tc?: string; busy?: boolean; at: number }
export interface Score { name: string; w: number; l: number; d: number; at: number }
export interface Ask { from: Person; tc: string; ch: string; dare?: li.Dare }
export interface Online {
  open: boolean; elsewhere: boolean; up: number; round: number; name: string; people: Person[]; seek: string | null; since: number;
  invite: { code: string; tc: string } | null; joining: { code: string; at: number } | null;
  out: { to: string; name: string; tc: string; ch: string } | null; inbox: Ask | null; note: string;
  table: Table | null; foes: Record<string, Score>;
  lichess: { in: boolean; me: li.Me | null; busy: boolean };
}
const NAMES = ['Red Knight', 'Black Rook', 'White Bishop', 'Iron Pawn', 'Paper King', 'Night Queen'];
const clean = (s: string) => s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 18);
const secs = (tc: string) => { const [m, i] = tc.split('+').map(Number); return { base: m * 60, inc: i }; };
const START: Online = { open: false, elsewhere: false, up: 0, round: 0, name: '', people: [], seek: null, since: 0, invite: null, joining: null, out: null, inbox: null, note: '', table: null, foes: {}, lichess: { in: false, me: null, busy: false } };

let state = START;
const subs = new Set<() => void>();
const set = (p: Partial<Online>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useOnline = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => START);
export const say = (note: string) => set({ note });

/* The game in progress */
interface Saved { room: string; peer: string; host: boolean; terms: Terms; seat: Colour; duel: DuelState }
let driver: Driver | null = null;
export const seat = () => driver;
const told = new Set<string>();
function refresh() {
  if (!driver) return;
  const t = driver.table(), was = state.table;
  if (was && t.key === was.key && t.line.length > was.line.length && t.line.length % 2 === (t.me === 'w' ? 0 : 1)) buzz(20);
  if (t.over && !told.has(t.key)) {
    told.add(t.key);
    if (t.via === 'checkmate' && t.over.by !== 'aborted' && was?.key === t.key && !was.over) {
      const id = (driver as Friend).peer, foe = t.names[t.me === 'w' ? 'b' : 'w'].name, old = state.foes[id] ?? { w: 0, l: 0, d: 0 };
      const k = t.over.won === null ? 'd' : t.over.won === t.me ? 'w' : 'l';
      const foes = { ...state.foes, [id]: { ...old, name: foe, at: Date.now(), [k]: old[k] + 1 } };
      try { localStorage.setItem(FOES, JSON.stringify(foes)); } catch { /* this visit only */ } set({ foes });
    }
  }
  set({ table: t });
}
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no motor */ } };

type Word = { hi?: 1; n?: string; to?: string; t?: Terms; seat?: Colour; s?: Snap };
/** A game between two Checkmate players. Every word is locked with a key that only the two of them hold. */
class Friend implements Driver {
  peer: string;
  duel: Duel | null = null;
  readonly room: string; readonly host: boolean;
  private readonly tag: string; private readonly lock: Lock; private readonly unlisten: () => void;
  private readonly timer: ReturnType<typeof setInterval>;
  private terms?: Terms; private seat?: Colour; private asked = 0;
  constructor(o: { room: string; host: boolean; peer?: string; terms?: Terms; seat?: Colour; from?: DuelState; peerName?: string }) {
    this.room = o.room; this.host = o.host; this.peer = o.peer ?? ''; this.terms = o.terms; this.seat = o.seat;
    this.tag = hex(`checkmate room ${o.room}`).slice(0, 40); this.lock = new Lock(o.room);
    if (o.peer && o.terms && o.seat) this.begin(o.terms, o.seat, o.from, o.peerName);
    this.unlisten = wire.listen(`r${this.tag.slice(0, 12)}`, { '#t': [this.tag] }, (n) => void this.hear(n));
    this.timer = setInterval(() => {
      if (this.duel) { this.duel.tick(this.duel.s.over ? 8_000 : 4_000); refresh(); }
      else if (!this.host && Date.now() - this.asked > 2_500) { this.asked = Date.now(); void this.tell({ hi: 1, n: state.name }); }
    }, 250);
  }
  private begin(terms: Terms, seat: Colour, from?: DuelState, peer?: string) {
    this.terms = terms; this.seat = seat;
    this.duel = new Duel({ terms, seat, from, peer, name: state.name, out: (s) => void this.tell({ to: this.peer, t: terms, seat, s }), changed: () => { this.save(); refresh(); } });
    if (driver && driver !== this) driver.leave();
    driver = this; keep('online:invite', null); set({ invite: null, joining: null, out: null, seek: null, inbox: null, note: '' });
    this.save(); this.duel.send(); refresh(); presence(); if (!from) { play('castle'); buzz(60); if (location.hash !== '#/online') location.hash = '#/online'; }
  }
  private save() { if (this.duel) keep('online:seat', { room: this.room, peer: this.peer, host: this.host, terms: this.terms, seat: this.seat, duel: this.duel.s } satisfies Partial<Saved>); }
  private async tell(w: Word) { wire.send([['t', this.tag]], await this.lock.shut(w)); }
  private async hear(n: Note) {
    if (n.pubkey === myId()) return;
    const w = await this.lock.open<Word>(n.content); if (!w) return;
    if (this.host && !this.peer && w.hi) { this.peer = n.pubkey; this.begin(this.terms!, this.seat!, undefined, clean(w.n ?? '') || 'Opponent'); return; }
    if (!this.host && !this.peer && w.t && w.seat && w.s) {
      if (w.to !== myId()) { this.leave(); set({ joining: null, note: 'Someone else already took this seat. Ask for a new link.' }); return; }
      const { base, inc } = w.t; if (!(base > 0 && base <= 10_800 && inc >= 0 && inc <= 180)) return;
      this.peer = n.pubkey; this.begin(w.t, w.seat === 'w' ? 'b' : 'w', undefined, clean(w.s.n));
    }
    if (n.pubkey !== this.peer) { if (this.host && w.hi) this.duel?.send(); return; }
    if (w.hi) this.duel?.send();
    if (w.s && this.duel && (!w.to || w.to === myId())) this.duel.take({ ...w.s, n: clean(w.s.n) || 'Opponent' });
  }
  table(): Table {
    const d = this.duel!, s = d.s, foe: Colour = d.me === 'w' ? 'b' : 'w';
    return {
      key: `${this.tag}:${s.g}`, rival: this.peer, via: 'checkmate', me: d.me, names: { [d.me]: { name: state.name }, [foe]: { name: s.peer } } as Table['names'], line: s.line,
      clock: { w: s.clock[0], b: s.clock[1] }, since: d.ticking ? s.since : null, base: this.terms!.base, inc: this.terms!.inc, over: s.over, offer: d.offered,
      again: s.again ? 'mine' : s.theirAgain ? 'theirs' : null, away: d.quiet > AWAY, claim: !s.over && s.line.length > 1 && d.quiet > GONE, connected: wire.up > 0,
      fault: s.fault ? 'A move that breaks the rules was refused.' : '', said: { [d.me]: s.said, [foe]: s.heard },
    };
  }
  move(u: string) { return this.duel!.move(u); } resign() { this.duel!.resign(); } abort() { this.duel!.abort(); } offer() { this.duel!.offer(); } decline() { this.duel!.decline(); }
  claim() { this.duel!.claim(); } say(n: number) { this.duel!.say(n); } rematch() { this.duel!.rematch(); }
  leave() { clearInterval(this.timer); this.unlisten(); }
}
let waiting: Friend | null = null;
const shut = () => { waiting?.leave(); waiting = null; };
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
export const linkOf = (code: string) => `${location.origin}${location.pathname}#/online/${code}`;

export function invite(tc: string) {
  shut(); stopSeek(); const code = newCode(), seat: Colour = crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'w' : 'b';
  waiting = new Friend({ room: code, host: true, terms: { ...secs(tc), first: 'w' }, seat });
  keep('online:invite', { code, tc, seat, at: Date.now() }); set({ invite: { code, tc }, note: '' });
}
export function join(raw: string) {
  const code = raw.trim().toLowerCase().split('/').pop()!.replace(/[^a-z0-9]/g, '');
  if (code.length !== 12) { set({ note: 'That code is not complete. Paste the whole link.' }); return; }
  if (state.invite?.code === code) { set({ note: 'This is your own link. Send it to a friend.' }); return; }
  shut(); stopSeek(); waiting = new Friend({ room: code, host: false }); set({ joining: { code, at: Date.now() }, note: '' });
}
export function cancel() { shut(); keep('online:invite', null); set({ invite: null, joining: null }); }
export function leaveTable() {
  driver?.leave(); if (driver === waiting) waiting = null; driver = null;
  keep('online:seat', null); keep('online:invite', null); set({ table: null, note: '' }); presence(true);
}

const playing = () => !!state.table && !state.table.over;

/* The lobby */
function presence(hi = false, bye = false) {
  if (!state.open) return;
  const busy = playing();
  wire.send([['t', LOBBY]], JSON.stringify({ n: state.name, ...(state.seek && !busy && { tc: state.seek }), ...(busy && { b: 1 }), ...(hi && { hi: 1 }), ...(bye && { bye: 1 }) }));
}
const locks = new Map<string, Lock>();
const lockOf = (id: string) => { if (!locks.has(id)) locks.set(id, new Lock(shared(id))); return locks.get(id)!; };
type Mail = { k: 'ask' | 'yes' | 'no' | 'stop'; ch: string; tc?: string; n?: string; auto?: 1 };
const mail = async (to: string, m: Mail) => wire.send([['p', to]], await lockOf(to).shut({ ...m, n: state.name }));
function lobby(n: Note) {
  if (n.pubkey === myId()) return;
  let w: { n?: string; tc?: string; b?: 1; hi?: 1; bye?: 1 }; try { w = JSON.parse(n.content); } catch { return; }
  const rest = state.people.filter((p) => p.id !== n.pubkey), name = clean(String(w.n ?? ''));
  if (w.bye || !name) { set({ people: rest }); return; }
  set({ people: [...rest, { id: n.pubkey, name, tc: TIMES.includes(w.tc ?? '') ? w.tc : undefined, busy: !!w.b, at: Date.now() }].slice(-300) });
  if (w.hi) setTimeout(() => presence(), Math.random() * 1500);
  pair();
}
/** Two people searching for the same clock meet at once. The lower id asks, so that they never ask each other. */
function pair() {
  if (!state.seek || state.out || playing()) return;
  const foe = state.people.find((p) => p.tc === state.seek && !p.busy && myId() < p.id && !passed.has(p.id));
  if (foe) ask(foe, state.seek, true);
}
const passed = new Set<string>();
const skip = (id: string) => { passed.add(id); setTimeout(() => passed.delete(id), 30_000); };
export function ask(p: Pick<Person, 'id' | 'name'>, tc: string, auto = false) {
  const ch = newCode(); set({ out: { to: p.id, name: p.name, tc, ch }, note: '' }); void mail(p.id, { k: 'ask', ch, tc, ...(auto && { auto: 1 }) });
  setTimeout(() => {
    if (state.out?.ch !== ch) return;
    if (auto) skip(p.id);
    void mail(p.id, { k: 'stop', ch }); set({ out: null, note: auto ? '' : `${p.name} did not answer.` }); if (auto) pair();
  }, auto ? 7_000 : 45_000);
}
export function unask() { const o = state.out; if (o) { if (o.to) void mail(o.to, { k: 'stop', ch: o.ch }); else void li.undare(o.ch).catch(() => undefined); } set({ out: null }); }
function meet(peer: string, name: string, ch: string, tc: string, asker: boolean) {
  shut(); const white = parseInt(hex(ch)[0], 16) % 2 === 0;
  waiting = new Friend({ room: `${shared(peer)}:${ch}`, host: asker, peer, peerName: name, terms: { ...secs(tc), first: 'w' }, seat: white === asker ? 'w' : 'b' });
}
async function post(n: Note) {
  if (n.pubkey === myId()) return;
  const m = await lockOf(n.pubkey).open<Mail>(n.content); if (!m) return;
  const name = clean(String(m.n ?? '')) || 'Someone';
  if (m.k === 'yes' && state.out?.ch === m.ch && state.out.to === n.pubkey) { if (!playing()) meet(n.pubkey, name, m.ch, state.out.tc, true); }
  else if (m.k === 'no' && state.out?.ch === m.ch) { const auto = !!state.seek; if (auto) skip(n.pubkey); set({ out: null, note: auto ? '' : `${name} said not now.` }); if (auto) pair(); }
  else if (m.k === 'stop' && state.inbox?.ch === m.ch) set({ inbox: null });
  else if (m.k === 'ask' && TIMES.includes(m.tc ?? '')) {
    const free = !playing() && !(state.out && state.out.to < n.pubkey && !m.auto);
    if (m.auto ? free && state.seek === m.tc : false) { void mail(n.pubkey, { k: 'yes', ch: m.ch }); meet(n.pubkey, name, m.ch, m.tc!, false); }
    else if (m.auto || !free || state.inbox || blocked.has(n.pubkey)) void mail(n.pubkey, { k: 'no', ch: m.ch });
    else { set({ inbox: { from: { id: n.pubkey, name, at: Date.now() }, tc: m.tc!, ch: m.ch } }); play('check'); buzz(90); }
  }
}
const blocked = new Set<string>();
export function reply(yes: boolean) {
  const i = state.inbox; if (!i) return; set({ inbox: null });
  if (i.dare) { li.answer(i.dare.id, yes).catch((e: Error) => set({ note: e.message })); return; }
  void mail(i.from.id, { k: yes ? 'yes' : 'no', ch: i.ch });
  if (yes) meet(i.from.id, i.from.name, i.ch, i.tc, false); else { blocked.add(i.from.id); setTimeout(() => blocked.delete(i.from.id), 60_000); }
}

/* The search */
let seeking: AbortController | null = null;
export function startSeek(tc: string) { shut(); set({ seek: tc, since: Date.now(), invite: null, joining: null, note: '' }); presence(true); pair(); }
export function startLichessSeek(tc: string, rated: boolean) {
  seeking = new AbortController(); const s = seeking; set({ since: Date.now(), note: '', lichess: { ...state.lichess, busy: true } });
  const { base, inc } = secs(tc);
  li.seek(base, inc, rated, s.signal).catch((e: Error) => { if (!s.signal.aborted) set({ note: e.message }); }).finally(() => { if (seeking === s) set({ lichess: { ...state.lichess, busy: false } }); });
}
export function stopSeek() { seeking?.abort(); seeking = null; if (state.seek || state.lichess.busy) { set({ seek: null, lichess: { ...state.lichess, busy: false } }); presence(); } }

/* Lichess */
let hush: (() => void) | null = null;
export async function lichessOn() {
  if (hush || !li.token()) return;
  hush = () => undefined; set({ lichess: { ...state.lichess, in: true } });
  try {
    const me = await li.account(); set({ lichess: { in: true, me, busy: state.lichess.busy } });
    hush = li.events({
      game: (id) => { if (state.table && !state.table.over) return; if (state.table?.key === `lichess:${id}`) return; stopSeek(); shut(); driver?.leave(); driver = new li.LichessGame(id, me.name, refresh, (u, b, i) => void lichessAsk(u, `${b / 60}+${i}`, false)); set({ out: null, inbox: null }); refresh(); play('castle'); buzz(60); location.hash = '#/online'; },
      dare: (d) => { if (!state.inbox && !(state.table && !state.table.over)) { set({ inbox: { from: { id: '', name: d.from, at: 0 }, tc: d.clock, ch: d.id, dare: d } }); play('check'); } },
      undare: (id, refused) => { if (state.inbox?.ch === id) set({ inbox: null }); if (state.out?.ch === id) set({ out: null, note: refused ? `${state.out.name} said not now.` : '' }); },
      link: (ok, e) => { if (!ok && e instanceof li.LichessError && e.status === 401) lichessOff(); },
    }, me.name);
  } catch (e) { hush = null; set({ note: (e as Error).message, lichess: { in: !!li.token(), me: null, busy: false } }); }
}
export function lichessOff() { hush?.(); hush = null; void li.signOut(); set({ lichess: { in: false, me: null, busy: false } }); }
export async function lichessAsk(user: string, tc: string, rated: boolean) {
  const { base, inc } = secs(tc);
  try {
    let ended = false;
    const ch = await li.dare(user, base, inc, rated, (how) => { ended = true; if (state.out?.name === user && !state.out.to) set({ out: null, note: how === 'accepted' ? '' : how === 'declined' ? `${user} said not now.` : `${user} did not answer.` }); });
    if (ended || !ch || (state.table?.via === 'lichess' && playing())) return;
    set({ out: { to: '', name: user, tc, ch }, note: '' });
    setTimeout(() => { if (state.out?.ch === ch) { void li.undare(ch).catch(() => undefined); set({ out: null, note: `${user} did not answer.` }); } }, 60_000);
  }
  catch (e) { set({ note: (e as Error).message }); }
}

export function rename(name: string) { const n = name.slice(0, 18); try { localStorage.setItem('checkmate.online.name', n); } catch { /* this visit only */ } set({ name: n }); }
export function settleName() { const n = clean(state.name) || `${NAMES[Math.floor(Math.random() * 6)]} ${10 + Math.floor(Math.random() * 90)}`; rename(n); presence(); }

/** Opens the line. Called when the online section opens, or at once when a game is waiting to go on. */
export function enter(steal = false) {
  if (state.open || (state.elsewhere && !steal)) return;
  set({ open: true, elsewhere: false });
  if (!navigator.locks) { begin(); return; }
  // One tab at a time: two tabs would answer the same challenge twice.
  void navigator.locks.request('checkmate-online', steal ? { steal } : { ifAvailable: true }, (lock) => {
    if (!lock) { set({ open: false, elsewhere: true }); return; }
    begin(); return new Promise<void>(() => undefined);
  }).catch(() => { shut(); driver?.leave(); driver = null; clearInterval(beat); wire.stop(); hush?.(); hush = null; set({ ...START, elsewhere: true }); });
}
let beat: ReturnType<typeof setInterval>;
const bye = () => presence(false, true);
function begin() {
  let name = ''; try { name = localStorage.getItem('checkmate.online.name') ?? ''; } catch { /* asks again */ }
  let foes: Online['foes'] = {}; try { foes = JSON.parse(localStorage.getItem(FOES) ?? '{}'); } catch { /* starts empty */ }
  set({ name, foes, lichess: { ...state.lichess, in: !!li.token() } });
  if (!clean(name)) settleName();
  wire.start(); wire.watch(() => { const was = state.up; set({ up: wire.up, round: wire.round }); if (!was && wire.up) presence(true); });
  wire.listen('lobby', { '#t': [LOBBY] }, lobby); wire.listen('mail', { '#p': [myId()] }, (n) => void post(n));
  beat = setInterval(() => { presence(); const people = state.people.filter((p) => Date.now() - p.at < BEAT * 2.6); if (people.length !== state.people.length) set({ people }); pair(); }, BEAT);
  addEventListener('pagehide', bye);
  const s = recall<Saved>('online:seat'), i = recall<{ code: string; tc: string; seat: Colour; at: number }>('online:invite');
  if (s?.duel && s.duel.over) keep('online:seat', null);
  if (s?.duel && !s.duel.over) { waiting = new Friend({ ...s, from: s.duel }); }
  else if (i && Date.now() - i.at < 3_600_000) { waiting = new Friend({ room: i.code, host: true, terms: { ...secs(i.tc), first: 'w' }, seat: i.seat }); set({ invite: { code: i.code, tc: i.tc } }); }
  void lichessOn();
}
/** On every page load: finish a Lichess sign-in, and pick up a game that a reload interrupted. */
export function wakeUp() {
  if (li.returning()) void li.finishSignIn().then((ok) => { enter(); if (ok) void lichessOn(); else set({ note: 'Lichess did not sign you in. Try again.' }); }).catch(() => { enter(); set({ note: 'Lichess could not be reached. Try again.' }); });
  else { const d = recall<Saved>('online:seat')?.duel; if (d && !d.over) enter(); }
}
