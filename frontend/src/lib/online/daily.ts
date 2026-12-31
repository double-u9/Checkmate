'use client';
/** A game at one move a day. The two players are rarely here together, so each one's side of the game is left,
 *  locked, with the relays (kind 30078, one note per game and player, replaced at every move) until the other looks. */
import { Duel, replay, type Colour, type DuelState, type Snap } from './duel';
import { hex, Lock, myId, STORED, wire, type Note } from './nostr';
import type { Driver, Table } from './table';

export const DAY = 86_400;
export interface DailyGame { code: string; host: boolean; peer: string; duel: DuelState; sent: boolean; made: number }
type Word = { n: string; /** From the one who made the game. */ h?: 1; to?: string; s?: Snap };
const KEY = 'checkmate.online.daily';
export const dailyTag = (code: string) => hex(`checkmate daily ${code}`).slice(0, 40);

export class Daily implements Driver {
  readonly duel: Duel;
  readonly g: DailyGame;
  private readonly lock: Lock; private readonly tag: string; private readonly changed: () => void; private readonly name: () => string;
  private taken = false; private wait?: ReturnType<typeof setTimeout>;
  /** The guest plays White, and so can start before the host is back. */
  constructor(g: Omit<DailyGame, 'duel'> & { duel?: DuelState }, name: () => string, changed: () => void) {
    this.lock = new Lock(`daily ${g.code}`); this.tag = dailyTag(g.code); this.changed = changed; this.name = name;
    this.duel = new Duel({ terms: { base: DAY, inc: 0, first: 'w', daily: true }, seat: g.host ? 'b' : 'w', name: name(), from: g.duel, peer: '', out: (s) => this.put(s), changed: () => this.changed() });
    this.g = { ...g, duel: this.duel.s };
  }
  get code() { return this.g.code; }
  get mine() { return !this.duel.s.over && this.duel.turn === this.duel.me && (!this.g.host || !!this.g.peer); }
  data(): DailyGame { return { ...this.g, duel: this.duel.s }; }
  /** Leaves this side of the game with the relays. Several changes at once go as one note. */
  put(s?: Snap) {
    clearTimeout(this.wait); this.g.sent = false;
    this.wait = setTimeout(() => void this.lock.shut({ n: this.name(), ...(this.g.host && { h: 1 as const }), to: this.g.peer || undefined, s: s && { ...s, n: this.name() } } satisfies Word).then((c) => wire.store(this.tag, c, () => { if (!this.g.sent) { this.g.sent = true; this.changed(); } })), 250);
  }
  async hear(n: Note) {
    if (n.pubkey === myId()) return;
    const w = await this.lock.open<Word>(n.content); if (!w) return;
    if (!!w.h === this.g.host) return; // two guests on one link must not end up playing each other
    if (this.g.peer && n.pubkey !== this.g.peer) return;
    // The host lets the first guest in. A guest learns from the host's note whether the seat is still free.
    if (!this.g.peer) { if (this.g.host && !w.s) return; this.g.peer = n.pubkey; }
    if (!this.g.host && w.to && w.to !== myId()) { this.taken = true; this.changed(); return; }
    this.duel.s.peer = String(w.n || 'Opponent').slice(0, 18);
    if (w.s) this.duel.take(w.s); else this.changed();
    if (this.g.host && this.duel.s.line.length < 2 && !this.duel.s.over) this.put(this.snap());
  }
  private snap(): Snap { const s = this.duel.s; return { g: s.g, m: s.line.join(' '), c: s.clock, at: s.since, n: this.name(), ...(s.over && { r: s.over }), ...(s.offer && { d: s.offer }), ...(s.declined && { e: s.declined }), ...(s.again && { x: 1 as const }), ...(s.said[0] && { s: s.said }) }; }
  /** On opening: say it again, since a relay may have dropped it. */
  open() { if (!this.g.sent || !this.duel.s.over) this.put(this.g.host && !this.g.peer ? undefined : this.snap()); }
  table(): Table {
    const d = this.duel, s = d.s, foe: Colour = d.me === 'w' ? 'b' : 'w', late = d.ticking && d.turn === foe && d.left(foe) <= 0;
    return {
      key: `daily:${this.tag}:${s.g}`, code: this.g.code, via: 'checkmate', daily: true, sent: this.g.sent, waiting: this.g.host && !this.g.peer, rival: this.g.peer || undefined, me: d.me, names: { [d.me]: { name: this.name() }, [foe]: { name: s.peer || 'Your friend' } } as Table['names'], line: s.line,
      clock: { w: s.clock[0], b: s.clock[1] }, since: d.ticking ? s.since : null, base: DAY, inc: 0, over: s.over, offer: d.offered, again: s.again ? 'mine' : s.theirAgain ? 'theirs' : null, away: false, claim: late, connected: wire.up > 0,
      fault: this.taken ? 'Someone else already took this seat. Ask for a new link.' : s.fault ? 'A move that breaks the rules was refused.' : '', said: { [d.me]: s.said, [foe]: s.heard },
    };
  }
  move(u: string) { return this.duel.move(u); } resign() { this.duel.resign(); } abort() { this.duel.abort(); } offer() { this.duel.offer(); } decline() { this.duel.decline(); }
  claim() { this.duel.claim(); } say(n: number) { this.duel.say(n); } rematch() { this.duel.rematch(); } leave() { /* the game stays in the list */ }
}

export function loadDaily(): DailyGame[] {
  try { return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as DailyGame[]).filter((g) => { try { replay(g.duel.line); return /^[a-z0-9]{12}$/.test(g.code); } catch { return false; } }); } catch { return []; }
}
export function saveDaily(all: DailyGame[]) { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* this visit only */ } }
export function listenDaily(codes: string[], on: (tag: string, n: Note) => void) {
  return codes.length ? wire.listen('daily', { kinds: [STORED], since: undefined, '#d': codes.map(dailyTag) }, (n) => on(n.tags.find((t) => t[0] === 'd')?.[1] ?? '', n)) : () => undefined;
}
