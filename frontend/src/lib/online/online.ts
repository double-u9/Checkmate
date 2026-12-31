'use client';
/** Everything online that outlives a screen: who is here, invitations, challenges, the search and the game itself. */
import { useSyncExternalStore } from 'react';
import { keep, recall } from '@/lib/keep';
import { play } from '@/lib/sound';
import { AWAY, Duel, GONE, replay, type Colour, type DuelState, type Snap, type Terms } from './duel';
import * as li from './lichess';
import { hex, Lock, myId, shared, wire, type Note } from './nostr';
import { Daily, listenDaily, loadDaily, saveDaily, dailyTag } from './daily';
import { Gang, type GangKind, type GangSaved, type GangView } from './gang';
import type { Driver, Table } from './table';

export const TIMES = ['1+0', '3+2', '5+0', '10+0', '15+10'];
const FOES = 'checkmate.online.foes';
const LOBBY = 'checkmate-lobby-1', BEAT = 20_000;
export interface Person { id: string; name: string; tc?: string; busy?: boolean; at: number }
export interface Score { name: string; w: number; l: number; d: number; at: number }
export const STAKES = [0, 25, 50, 100];
/** Two people walking through a finished game together. */
export interface Together { key: string; ply: number; at: number; here: boolean; mine: boolean }
export interface Ask { from: Person; tc: string; ch: string; stake: number; dare?: li.Dare }
export interface Online {
  open: boolean; elsewhere: boolean; up: number; round: number; name: string; people: Person[]; seek: string | null; since: number;
  invite: { code: string; tc: string; stake: number } | null; joining: { code: string; at: number } | null;
  out: { to: string; name: string; tc: string; ch: string; stake?: number } | null; inbox: Ask | null; note: string;
  purse: number; won: number; together: Together | null; watch: { code: string; names: string[] } | null;
  gang: GangView | null; daily: Table[]; table: Table | null; foes: Record<string, Score>;
  lichess: { in: boolean; me: li.Me | null; busy: boolean };
}
const NAMES = ['Red Knight', 'Black Rook', 'White Bishop', 'Iron Pawn', 'Paper King', 'Night Queen'];
const clean = (s: string) => s.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 18);
const secs = (tc: string) => { const [m, i] = tc.split('+').map(Number); return { base: m * 60, inc: i }; };
const START: Online = { open: false, elsewhere: false, up: 0, round: 0, name: '', people: [], seek: null, since: 0, invite: null, joining: null, out: null, inbox: null, note: '', purse: 1000, won: 0, together: null, watch: null, gang: null, daily: [], table: null, foes: {}, lichess: { in: false, me: null, busy: false } };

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
  if (t.over && t.cup && !t.watching) gang?.report(t.cup - 1, t.over.won ?? 'd');
  if (was && t.key === was.key && t.line.length > was.line.length && t.line.length % 2 === (t.me === 'w' ? 0 : 1)) buzz(20);
  if (t.over && !t.watching && !told.has(t.key)) {
    told.add(t.key);
    if (t.via === 'checkmate' && t.rival && t.over.by !== 'aborted' && was?.key === t.key && !was.over) {
      const id = t.rival, foe = t.names[t.me === 'w' ? 'b' : 'w'].name, old = state.foes[id] ?? { w: 0, l: 0, d: 0 };
      const k = t.over.won === null ? 'd' : t.over.won === t.me ? 'w' : 'l';
      const foes = { ...state.foes, [id]: { ...old, name: foe, at: Date.now(), [k]: old[k] + 1 } };
      try { localStorage.setItem(FOES, JSON.stringify(foes)); } catch { /* this visit only */ } set({ foes });
      const pot = t.stake ?? 0; if (pot) pay(k === 'w' ? pot : k === 'l' ? -pot : 0);
    }
  }
  if (was && was.key !== t.key) set({ won: 0, together: null });
  set({ table: t }); show();
}
/** Points for fun. They live in this browser and cannot be bought or sold. Whoever runs out starts again with 500. */
function pay(won: number) { let purse = state.purse + won; if (purse < 100) purse = 500; try { localStorage.setItem('checkmate.online.points', String(purse)); } catch { /* this visit only */ } set({ purse, won }); }
const stakeOf = (n: unknown) => (STAKES.includes(Number(n)) ? Number(n) : 0);
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no motor */ } };

type Word = { v?: { p: number; on: 0 | 1 }; e?: number; hi?: 1; n?: string; to?: string; t?: Terms; seat?: Colour; s?: Snap };
/** A game between two Checkmate players. Every word is locked with a key that only the two of them hold. */
class Friend implements Driver {
  peer: string;
  duel: Duel | null = null;
  readonly room: string; readonly host: boolean; private readonly stake: number;
  private readonly tag: string; private readonly lock: Lock; private readonly unlisten: () => void;
  private readonly timer: ReturnType<typeof setInterval>;
  private terms?: Terms; private seat?: Colour; private asked = 0; private eyes = 0;
  constructor(o: { room: string; host: boolean; peer?: string; terms?: Terms; seat?: Colour; from?: DuelState; peerName?: string; stake?: number }) {
    this.room = o.room; this.host = o.host; this.peer = o.peer ?? ''; this.terms = o.terms; this.seat = o.seat; this.stake = o.stake ?? 0;
    this.tag = hex(`checkmate room ${o.room}`).slice(0, 40); this.lock = new Lock(o.room);
    if (o.peer && o.terms && o.seat) this.begin(o.terms, o.seat, o.from, o.peerName);
    this.unlisten = wire.listen(`r${this.tag.slice(0, 12)}`, { '#t': [this.tag] }, (n) => void this.hear(n));
    this.timer = setInterval(() => {
      if (this.duel) { this.duel.tick(this.duel.s.over ? 8_000 : 4_000); refresh(); }
      else if (!this.host && Date.now() - this.asked > 2_500) { this.asked = Date.now(); void this.tell({ hi: 1, n: state.name }); }
    }, 250);
  }
  /** Where this player stands in the shared look at the finished game. */
  look(p: number, on: 0 | 1 = 1) { void this.tell({ to: this.peer, v: { p, on } }); }
  private begin(terms: Terms, seat: Colour, from?: DuelState, peer?: string) {
    this.terms = terms; this.seat = seat;
    this.duel = new Duel({ terms, seat, from, peer, name: state.name, out: (s) => void this.tell({ to: this.peer, t: terms, seat, s, ...(state.watch && { e: state.watch.names.length }) }), changed: () => { this.save(); refresh(); } });
    if (driver && driver !== this) { closeStage(); driver.leave(); }
    driver = this; keep('online:invite', null); set({ invite: null, joining: null, out: null, seek: null, inbox: null, note: '' });
    this.save(); this.duel.send(); refresh(); presence(); if (!from) { play('castle'); buzz(60); if (location.hash !== '#/online') location.hash = '#/online'; }
  }
  private save() { if (this.duel && driver === this) keep('online:seat', { room: this.room, peer: this.peer, host: this.host, terms: this.terms, seat: this.seat, duel: this.duel.s } satisfies Partial<Saved>); }
  private async tell(w: Word) { wire.send([['t', this.tag]], await this.lock.shut(w)); }
  private async hear(n: Note) {
    if (n.pubkey === myId()) return;
    const w = await this.lock.open<Word>(n.content); if (!w) return;
    if (this.host && !this.peer && w.hi) { this.peer = n.pubkey; this.begin(this.terms!, this.seat!, undefined, clean(w.n ?? '') || 'Opponent'); return; }
    if (!this.host && !this.peer && w.t && w.seat && w.s) {
      if (w.to !== myId()) { this.leave(); set({ joining: null, note: 'Someone else already took this seat. Ask for a new link.' }); return; }
      const { base, inc } = w.t; if (!(base > 0 && base <= 10_800 && inc >= 0 && inc <= 180)) return;
      w.t.stake = stakeOf(w.t.stake) === this.stake ? this.stake : 0;
      this.peer = n.pubkey; this.begin(w.t, w.seat === 'w' ? 'b' : 'w', undefined, clean(w.s.n));
    }
    if (n.pubkey !== this.peer) { if (this.host && w.hi) this.duel?.send(); return; }
    if (w.hi) this.duel?.send();
    if (w.e !== undefined && Number(w.e) !== this.eyes) { this.eyes = Math.min(99, Number(w.e) || 0); refresh(); }
    if (w.v && this.duel?.s.over) { const key = this.table().key, mine = state.together?.key === key && state.together.mine; set({ together: { key, ply: Number(w.v.p) || 0, at: Date.now(), here: !!w.v.on, mine } }); }
    if (w.s && this.duel && (!w.to || w.to === myId())) this.duel.take({ ...w.s, n: clean(w.s.n) || 'Opponent' });
  }
  table(): Table {
    const d = this.duel!, s = d.s, foe: Colour = d.me === 'w' ? 'b' : 'w';
    return {
      key: `${this.tag}:${s.g}`, rival: this.peer, stake: this.terms!.stake, cup: this.terms!.cup, eyes: Math.max(this.eyes, state.watch?.names.length ?? 0), via: 'checkmate', me: d.me, names: { [d.me]: { name: state.name }, [foe]: { name: s.peer } } as Table['names'], line: s.line,
      clock: { w: s.clock[0], b: s.clock[1] }, since: d.ticking ? s.since : null, base: this.terms!.base, inc: this.terms!.inc, over: s.over, offer: d.offered,
      again: s.again ? 'mine' : s.theirAgain ? 'theirs' : null, away: d.quiet > AWAY, claim: !s.over && (s.line.length > 1 || !!this.terms!.cup) && d.quiet > GONE, connected: wire.up > 0,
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
export const linkOf = (code: string, stake = 0) => `${location.origin}${location.pathname}#/online/${code}${stake ? `-${stake}` : ''}`;
export const stakeIn = (code: string) => stakeOf(code.split('-')[1]);

export function invite(tc: string, stake = 0) {
  shut(); stopSeek(); const code = newCode(), seat: Colour = crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? 'w' : 'b';
  waiting = new Friend({ room: code, host: true, terms: { ...secs(tc), first: 'w', stake }, seat });
  keep('online:invite', { code, tc, stake, seat, at: Date.now() }); set({ invite: { code, tc, stake }, note: '' });
}
export function join(raw: string) {
  const [head, tail] = raw.trim().toLowerCase().split('/').pop()!.split('-'), code = head.replace(/[^a-z0-9]/g, '');
  if (tail === '2v2' || tail === 'cup') { joinGang(`${code}-${tail}`); return; }
  if (tail === 'day') { joinDaily(`${code}-day`); return; }
  if (code.length !== 12) { set({ note: 'That code is not complete. Paste the whole link.' }); return; }
  if (state.invite?.code === code) { set({ note: 'This is your own link. Send it to a friend.' }); return; }
  shut(); stopSeek(); waiting = new Friend({ room: code, host: false, stake: stakeOf(tail) }); set({ joining: { code, at: Date.now() }, note: '' });
}
export function cancel() { shut(); keep('online:invite', null); set({ invite: null, joining: null }); }
export function leaveTable() {
  if (state.together?.mine && driver instanceof Friend) driver.look(0, 0);
  // After a cup game this side stays on the line a little, so that the other one surely hears how it ended.
  const old = driver, cup = !!state.table?.cup; closeStage(); if (cup && old) setTimeout(() => old.leave(), 20_000); if (old === waiting) waiting = null; driver = null; if (!cup) old?.leave();
  keep('online:seat', null); keep('online:invite', null); set({ table: null, together: null, won: 0, note: '' }); presence(true);
}

const playing = () => !!state.table && !state.table.over && !state.table.watching && !state.table.daily;

/* One move a day */
let days: Daily[] = [], deaf = () => undefined as void;
function daysChanged(d?: Daily) {
  saveDaily(days.map((x) => x.data()));
  set({ daily: days.map((x) => x.table()) });
  if (d && d === driver) refresh();
  const n = days.filter((x) => x.mine).length; try { void (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => undefined); } catch { /* no badge here */ }
}
function follow() {
  deaf(); deaf = listenDaily(days.map((d) => d.code), (tag, n) => { const d = days.find((x) => dailyTag(x.code) === tag); if (!d) return; const was = d.duel.s.line.length; void d.hear(n).then(() => { if (d.duel.s.line.length > was && d !== driver) { play('move'); buzz(40); } }); });
}
const addDaily = (g: ConstructorParameters<typeof Daily>[0]) => { const d: Daily = new Daily(g, () => state.name, () => daysChanged(d)); days = [d, ...days]; return d; };
export const dailyLink = (code: string) => `${location.origin}${location.pathname}#/online/${code}-day`;
export const isDaily = (code: string) => code.endsWith('-day');
export function inviteDaily() { const d = addDaily({ code: newCode(), host: true, peer: '', sent: false, made: Date.now() }); follow(); d.open(); daysChanged(); openDaily(d.code); }
export function joinDaily(raw: string) {
  const code = raw.split('-')[0]; if (!/^[a-z0-9]{12}$/.test(code)) { set({ note: 'That code is not complete. Paste the whole link.' }); return; }
  if (!days.some((d) => d.code === code)) { const d = addDaily({ code, host: false, peer: '', sent: false, made: Date.now() }); follow(); d.open(); }
  daysChanged(); openDaily(code);
}
export function openDaily(code: string) { const d = days.find((x) => x.code === code); if (!d || playing()) return; shut(); if (driver && driver !== d) driver.leave(); driver = d; set({ note: '', invite: null, joining: null, together: null }); refresh(); if (location.hash !== '#/online') location.hash = '#/online'; }
export function dropDaily(code: string) { days = days.filter((d) => d.code !== code); if (driver instanceof Daily && driver.code === code) { driver = null; set({ table: null }); } follow(); daysChanged(); }

/* A room for four */
let gang: Gang | null = null;
const GANG = /^([a-z0-9]{12})-(2v2|cup)$/;
export const gangLink = (code: string, kind: GangKind) => `${location.origin}${location.pathname}#/online/${code}-${kind}`;
export const gangIn = (code: string) => GANG.exec(code)?.[2] as GangKind | undefined;
export const gangDo = () => gang;
function setGang(v: GangSaved, kind: GangKind) {
  let saved = '';
  const g: Gang = new Gang(v, kind, {
    name: () => state.name,
    changed: () => { if (gang !== g) return; const now = g.view(); if (JSON.stringify(now) !== JSON.stringify(state.gang)) set({ gang: now }); const v = JSON.stringify(g.v); if (v !== saved) { saved = v; keep('online:gang', JSON.parse(v)); } refresh(); },
    board: (d) => { if (driver && driver !== d) { closeStage(); driver.leave(); } driver = d; queueMicrotask(() => { refresh(); presence(); play('castle'); buzz(60); }); if (location.hash !== '#/online') location.hash = '#/online'; },
    playing: (i) => driver instanceof Friend && driver.duel?.terms.cup === i + 1,
    match: (room, i, peer, name, side, tc) => { shut(); waiting = new Friend({ room, host: side === 'w', peer, peerName: name, terms: { ...secs(tc), first: 'w', cup: i + 1 }, seat: side }); },
    ended: () => leaveGang(),
  });
  gang = g; keep('online:gang', { ...v }); set({ gang: g.view(), note: '' }); g.begin();
}
export function makeGang(kind: GangKind, tc: string) { shut(); stopSeek(); gang?.leave(); setGang(Gang.fresh(newCode(), true, kind, tc, state.name), kind); }
export function joinGang(raw: string) { const m = GANG.exec(raw); if (!m) { set({ note: 'That code is not complete. Paste the whole link.' }); return; } if (gang?.v.code === m[1]) return; shut(); stopSeek(); gang?.leave(); setGang(Gang.fresh(m[1], false, m[2] as GangKind, '', state.name), m[2] as GangKind); }
export function leaveGang() {
  const g = gang; if (!g) return; gang = null; g.leave(); const d = driver; driver = null; closeStage(); if (d instanceof Friend) { if (!d.duel?.s.over) d.duel?.resign(); setTimeout(() => d.leave(), 5_000); } waiting = null;
  keep('online:gang', null); keep('online:seat', null); set({ gang: null, table: null, note: '' }); presence(true); if (location.hash !== '#/online') location.hash = '#/online';
}

/* Looking at the finished game together */
export function together(ply: number) { const t = state.table; if (!t?.over || !(driver instanceof Friend)) return; driver.look(ply); if (!state.together?.mine) set({ together: { ply, at: 0, here: false, ...state.together, key: t.key, mine: true } }); }
export function apart() { if (driver instanceof Friend) driver.look(0, 0); set({ together: state.together && { ...state.together, mine: false } }); }

/* Friends who watch. The player sends pictures of the game to a room of its own: whoever has that link can look and nothing else. */
type Sight = { hi?: 1; n?: string; no?: 1; t?: Omit<Table, 'since'> & { left: [number, number]; go: boolean } };
let stage: { lock: Lock; tag: string; stop: () => void; seen: Map<string, { n: string; at: number }>; last: string; sent: number } | null = null;
const tagOf = (code: string) => hex(`checkmate watch ${code}`).slice(0, 40);
export const watchLink = (code: string) => `${location.origin}${location.pathname}#/watch/${code}`;
function show(force = false) {
  const t = state.table; if (!stage || !t) return;
  const what = [t.key, t.line.length, t.over?.by, t.offer, JSON.stringify(t.said), t.away].join(); if (!force && what === stage.last && Date.now() - stage.sent < 5_000) return;
  stage.last = what; stage.sent = Date.now();
  const turn = t.line.length % 2 ? 'b' : 'w', left = (c: Colour) => Math.max(0, t.clock[c] - (t.since && c === turn ? Date.now() - t.since : 0)), { since, ...rest } = t;
  void stage.lock.shut({ t: { ...rest, url: undefined, fault: '', left: [left('w'), left('b')], go: since !== null } } satisfies Sight).then((c) => stage && wire.send([['t', stage.tag]], c));
}
export function openStage(again?: string) {
  if (stage) return; const code = again ?? newCode(), lock = new Lock(`watch ${code}`), tag = tagOf(code), seen = new Map<string, { n: string; at: number }>();
  const names = () => { for (const [k, v] of seen) if (Date.now() - v.at > 20_000) seen.delete(k); const now = [...seen.values()].map((v) => v.n); if (now.join() !== state.watch?.names.join()) { set({ watch: { code, names: now } }); refresh(); } };
  const un = wire.listen('stage', { '#t': [tag] }, (n) => void lock.open<Sight>(n.content).then((w) => { if (!w?.hi || n.pubkey === myId()) return; const first = !seen.has(n.pubkey); seen.set(n.pubkey, { n: clean(String(w.n ?? '')) || 'Someone', at: Date.now() }); if (seen.size > 60) seen.delete(seen.keys().next().value!); names(); if (first) show(true); }));
  const beat = setInterval(names, 5_000);
  stage = { lock, tag, seen, last: '', sent: 0, stop: () => { clearInterval(beat); un(); } };
  keep('online:stage', code); set({ watch: { code, names: [] } }); show(true);
}
function closeStage() { if (!stage) return; const { lock, tag } = stage; void lock.shut({ no: 1 } satisfies Sight).then((c) => wire.send([['t', tag]], c)); stage.stop(); stage = null; keep('online:stage', null); set({ watch: null }); }

class Watcher implements Driver {
  private t: Table; private readonly lock: Lock; private readonly tag: string; private readonly un: () => void; private readonly timer: ReturnType<typeof setInterval>; private at = 0;
  constructor(readonly code: string) {
    this.lock = new Lock(`watch ${code}`); this.tag = tagOf(code);
    this.t = { key: `watch:${code}`, via: 'checkmate', watching: true, me: 'w', names: { w: { name: '' }, b: { name: '' } }, line: [], clock: { w: 0, b: 0 }, since: null, base: 0, inc: 0, over: null, offer: null, again: null, away: false, claim: false, connected: true, fault: '', said: {} };
    this.un = wire.listen('watch', { '#t': [this.tag] }, (n) => void this.hear(n));
    const hi = () => void this.tell({ hi: 1, n: state.name }); hi(); this.timer = setInterval(() => { hi(); this.set({ connected: wire.up > 0, away: this.at > 0 && Date.now() - this.at > 16_000 }); }, 6_000);
  }
  private async tell(w: Sight) { wire.send([['t', this.tag]], await this.lock.shut(w)); }
  private set(p: Partial<Table>) { this.t = { ...this.t, ...p }; if (driver === this && this.at) refresh(); }
  private async hear(n: Note) {
    const w = await this.lock.open<Sight>(n.content); if (!w || n.pubkey === myId()) return;
    if (w.no) { this.t = { ...this.t, over: this.t.over ?? { won: null, by: 'aborted' } }; refresh(); return; }
    if (!w.t || !Array.isArray(w.t.line)) return;
    try { replay(w.t.line); } catch { return; }
    const { left, go, ...t } = w.t; this.at = Date.now();
    this.set({ ...t, key: `watch:${t.key}`, names: { w: { ...t.names.w, name: clean(t.names.w.name) }, b: { ...t.names.b, name: clean(t.names.b.name) } }, rival: undefined, watching: true, clock: { w: Number(left[0]) || 0, b: Number(left[1]) || 0 }, since: go ? Date.now() : null, offer: null, again: null, claim: false, fault: '', connected: true, away: t.away });
  }
  table() { return this.t; }
  move() { return false; } resign() { /* only looking */ } abort() { /* only looking */ } offer() { /* only looking */ } decline() { /* only looking */ } claim() { /* only looking */ } rematch() { /* only looking */ }
  leave() { clearInterval(this.timer); this.un(); }
}
export function watchGame(code: string) { if (driver instanceof Watcher && driver.code === code) return; if (playing() && !(driver instanceof Watcher)) return; shut(); driver?.leave(); driver = new Watcher(code); set({ table: null, note: '' }); }

/* The lobby */
function presence(hi = false, bye = false) {
  if (!state.open) return;
  const busy = playing() || !!gang;
  wire.send([['t', LOBBY]], JSON.stringify({ n: state.name, ...(state.seek && !busy && { tc: state.seek }), ...(busy && { b: 1 }), ...(hi && { hi: 1 }), ...(bye && { bye: 1 }) }));
}
const locks = new Map<string, Lock>();
const lockOf = (id: string) => { if (!locks.has(id)) locks.set(id, new Lock(shared(id))); return locks.get(id)!; };
type Mail = { k: 'ask' | 'yes' | 'no' | 'stop'; ch: string; tc?: string; n?: string; auto?: 1; st?: number };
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
export function ask(p: Pick<Person, 'id' | 'name'>, tc: string, auto = false, stake = 0) {
  const ch = newCode(); set({ out: { to: p.id, name: p.name, tc, ch, stake }, note: '' }); void mail(p.id, { k: 'ask', ch, tc, st: stake, ...(auto && { auto: 1 }) });
  setTimeout(() => {
    if (state.out?.ch !== ch) return;
    if (auto) skip(p.id);
    void mail(p.id, { k: 'stop', ch }); set({ out: null, note: auto ? '' : `${p.name} did not answer.` }); if (auto) pair();
  }, auto ? 7_000 : 45_000);
}
export function unask() { const o = state.out; if (o) { if (o.to) void mail(o.to, { k: 'stop', ch: o.ch }); else void li.undare(o.ch).catch(() => undefined); } set({ out: null }); }
function meet(peer: string, name: string, ch: string, tc: string, asker: boolean, stake = 0) {
  shut(); const white = parseInt(hex(ch)[0], 16) % 2 === 0;
  waiting = new Friend({ room: `${shared(peer)}:${ch}`, host: asker, peer, peerName: name, terms: { ...secs(tc), first: 'w', stake }, seat: white === asker ? 'w' : 'b' });
}
async function post(n: Note) {
  if (n.pubkey === myId()) return;
  const m = await lockOf(n.pubkey).open<Mail>(n.content); if (!m) return;
  const name = clean(String(m.n ?? '')) || 'Someone';
  if (m.k === 'yes' && state.out?.ch === m.ch && state.out.to === n.pubkey) { if (!playing()) meet(n.pubkey, name, m.ch, state.out.tc, true, state.out.stake); }
  else if (m.k === 'no' && state.out?.ch === m.ch) { const auto = !!state.seek; if (auto) skip(n.pubkey); set({ out: null, note: auto ? '' : `${name} said not now.` }); if (auto) pair(); }
  else if (m.k === 'stop' && state.inbox?.ch === m.ch) set({ inbox: null });
  else if (m.k === 'ask' && TIMES.includes(m.tc ?? '')) {
    const free = !playing() && !gang && !(state.out && state.out.to < n.pubkey && !m.auto);
    if (m.auto ? free && state.seek === m.tc : false) { void mail(n.pubkey, { k: 'yes', ch: m.ch }); meet(n.pubkey, name, m.ch, m.tc!, false); }
    else if (m.auto || !free || state.inbox || blocked.has(n.pubkey)) void mail(n.pubkey, { k: 'no', ch: m.ch });
    else { set({ inbox: { from: { id: n.pubkey, name, at: Date.now() }, tc: m.tc!, ch: m.ch, stake: stakeOf(m.st) } }); play('check'); buzz(90); }
  }
}
const blocked = new Set<string>();
export function reply(yes: boolean) {
  const i = state.inbox; if (!i) return; set({ inbox: null });
  if (i.dare) { li.answer(i.dare.id, yes).catch((e: Error) => set({ note: e.message })); return; }
  void mail(i.from.id, { k: yes ? 'yes' : 'no', ch: i.ch });
  if (yes) meet(i.from.id, i.from.name, i.ch, i.tc, false, i.stake); else { blocked.add(i.from.id); setTimeout(() => blocked.delete(i.from.id), 60_000); }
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
      dare: (d) => { if (!state.inbox && !(state.table && !state.table.over)) { set({ inbox: { from: { id: '', name: d.from, at: 0 }, tc: d.clock, ch: d.id, stake: 0, dare: d } }); play('check'); } },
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
  }).catch(() => { stage?.stop(); stage = null; shut(); driver?.leave(); driver = null; gang?.leave(false); gang = null; clearInterval(beat); days = []; wire.stop(); hush?.(); hush = null; set({ ...START, elsewhere: true }); });
}
let beat: ReturnType<typeof setInterval>;
const bye = () => presence(false, true);
function begin() {
  let name = ''; try { name = localStorage.getItem('checkmate.online.name') ?? ''; } catch { /* asks again */ }
  let foes: Online['foes'] = {}; try { foes = JSON.parse(localStorage.getItem(FOES) ?? '{}'); } catch { /* starts empty */ }
  let purse = 1000; try { purse = Number(localStorage.getItem('checkmate.online.points') ?? 1000) || 1000; } catch { /* starts at 1000 */ }
  set({ name, purse, foes, lichess: { ...state.lichess, in: !!li.token() } });
  if (!clean(name)) settleName();
  wire.start(); wire.watch(() => { const was = state.up; set({ up: wire.up, round: wire.round }); if (!was && wire.up) presence(true); });
  wire.listen('lobby', { '#t': [LOBBY] }, lobby); wire.listen('mail', { '#p': [myId()] }, (n) => void post(n));
  beat = setInterval(() => { presence(); const people = state.people.filter((p) => Date.now() - p.at < BEAT * 2.6); if (people.length !== state.people.length) set({ people }); pair(); }, BEAT);
  addEventListener('pagehide', bye);
  const s = recall<Saved>('online:seat'), i = recall<{ code: string; tc: string; stake?: number; seat: Colour; at: number }>('online:invite');
  if (s?.duel && s.duel.over) keep('online:seat', null);
  if (s?.duel && !s.duel.over) { waiting = new Friend({ ...s, from: s.duel }); const w = recall<string>('online:stage'); if (w) openStage(w); }
  else if (i && Date.now() - i.at < 3_600_000) { waiting = new Friend({ room: i.code, host: true, terms: { ...secs(i.tc), first: 'w', stake: i.stake }, seat: i.seat }); set({ invite: { code: i.code, tc: i.tc, stake: i.stake ?? 0 } }); }
  const room = recall<GangSaved>('online:gang'); if (room?.code && Date.now() - room.at < 12 * 3_600_000 && (room.r || room.host)) setGang(room, room.r?.k ?? 'cup');
  days = []; for (const g of loadDaily().reverse()) addDaily(g); follow(); days.forEach((d) => d.open()); daysChanged();
  void lichessOn();
}
/** On every page load: finish a Lichess sign-in, and pick up a game that a reload interrupted. */
export function wakeUp() {
  if (li.returning()) void li.finishSignIn().then((ok) => { enter(); if (ok) void lichessOn(); else set({ note: 'Lichess did not sign you in. Try again.' }); }).catch(() => { enter(); set({ note: 'Lichess could not be reached. Try again.' }); });
  else { const d = recall<Saved>('online:seat')?.duel; if ((d && !d.over) || recall<GangSaved>('online:gang')?.r || loadDaily().some((g) => !g.duel.over)) enter(); }
}
