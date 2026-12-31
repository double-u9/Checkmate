'use client';
/** A room with four chairs, for two against two or for a small cup. Whoever made it seats people; once it has
 *  started, all four keep the same list and repeat it, so any of them can drop out and come back. */
import { hex, Lock, myId, wire, type Note } from './nostr';
import { CUP, cupGame, Pairs, roundDone, type CupResults, type PairSnap, type PairState } from './pairs';
import type { Colour } from './duel';
import type { Driver, Table } from './table';

export type GangKind = '2v2' | 'cup';
interface Seated { id: string; n: string }
interface Roster { h: string; k: GangKind; tc: string; s: (Seated | null)[]; go: boolean; no: number }
interface Beat { n: string; want?: number; bye?: 1; r?: Roster; res?: CupResults; ok?: number; p?: PairSnap }
export interface GangSaved { code: string; r: Roster | null; host: boolean; res: CupResults; own: number[]; ok: number; pairs?: PairState; at: number }
export interface GangChair { id: string; name: string; here: boolean; ok: number }
export interface GangView { code: string; kind: GangKind; tc: string; host: boolean; found: boolean; full: boolean; go: boolean; me: number; seats: (GangChair | null)[]; res: CupResults; round: number; game: number; rival: number; ok: number; absent: boolean; no: number }
interface Hooks { name: () => string; changed: () => void; board: (d: Driver) => void; match: (room: string, i: number, peer: string, name: string, side: Colour, tc: string) => void; playing: (i: number) => boolean; ended: () => void }
const HERE = 12_000, LOST = 60_000;
const clean = (s: unknown) => String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 18) || 'Someone';

export class Gang {
  readonly v: GangSaved;
  private readonly kind: GangKind; private readonly h: Hooks; private readonly lock: Lock; private readonly tag: string;
  private readonly un: () => void; private readonly timers: ReturnType<typeof setInterval>[];
  private heard = new Map<string, { at: number; ok: number }>();
  private pairs: Pairs | null = null; private full = false; private want?: number;
  constructor(v: GangSaved, kind: GangKind, h: Hooks) {
    this.v = v; this.kind = kind; this.h = h; this.lock = new Lock(`four ${v.code}`); this.tag = hex(`checkmate four ${v.code}`).slice(0, 40);
    this.un = wire.listen('four', { '#t': [this.tag] }, (n) => void this.hear(n));
    this.timers = [setInterval(() => this.beat(), 2_500), setInterval(() => { if (this.pairs) { this.pairs.tick(); this.h.changed(); } }, 250)];
  }
  /** Called once the store knows this room. */
  begin() { if (this.v.r?.go) this.open(); this.beat(); }
  static fresh(code: string, host: boolean, kind: GangKind, tc: string, name: string): GangSaved {
    return { code, host, r: host ? { h: myId(), k: kind, tc, s: [{ id: myId(), n: name }, null, null, null], go: false, no: 1 } : null, res: {}, own: [], ok: -1, at: Date.now() };
  }
  private get me() { return this.v.r?.s.findIndex((x) => x?.id === myId()) ?? -1; }
  private here(id: string) { return id === myId() || Date.now() - (this.heard.get(id)?.at ?? 0) < HERE; }
  private get round() { return [0, 1, 2].find((r) => !roundDone(this.v.res, r)) ?? 3; }

  view(): GangView {
    const { r, res, ok, code, host } = this.v, me = this.me, round = this.round, game = me >= 0 && round < 3 ? cupGame(me, round) : -1, rival = game >= 0 ? CUP[game].find((c) => c !== me)! : -1;
    const foe = r?.s[rival]?.id;
    return {
      code, kind: this.kind, tc: r?.tc ?? '', host, found: !!r, full: this.full, go: !!r?.go, me, no: r?.no ?? 1, res, round, game, rival, ok,
      seats: r ? r.s.map((x) => x && { id: x.id, name: x.n, here: this.here(x.id), ok: x.id === myId() ? ok : this.heard.get(x.id)?.ok ?? -1 }) : [null, null, null, null],
      absent: !!foe && ok >= round && (this.heard.get(foe)?.ok ?? -1) < round && Date.now() - Math.max(this.heard.get(foe)?.at ?? 0, this.since) > LOST,
    };
  }
  private since = Date.now();
  private async tell(b: Partial<Beat>) { wire.send([['t', this.tag]], await this.lock.shut({ n: this.h.name(), ...b })); }
  private beat() {
    const r = this.v.r;
    if (this.v.host && r && !r.go) { const s = r.s.map((x) => (x && !this.here(x.id) ? null : x)); if (s.some((x, i) => x !== r.s[i])) r.s = s; }
    if (this.full && this.me < 0) return;
    void this.tell({ ...(r && (this.v.host || r.go) && { r }), ...(!r?.go && this.want !== undefined && { want: this.want }), ...(r?.go && this.kind === 'cup' && { res: this.v.res, ok: this.v.ok }) });
    this.go(); this.h.changed();
  }
  private async hear(note: Note) {
    if (note.pubkey === myId()) return;
    const b = await this.lock.open<Beat>(note.content); if (!b) return;
    const id = note.pubkey, v = this.v;
    this.heard.set(id, { at: Date.now(), ok: Number(b.ok ?? -1) });
    if (b.r) this.learn(id, b.r);
    const r = v.r;
    if (v.host && r && !r.go) {
      const now = r.s.findIndex((x) => x?.id === id), n = clean(b.n);
      if (b.bye) { if (now >= 0) r.s[now] = null; }
      else {
        const free = b.want !== undefined && r.s[b.want] === null ? b.want : -1, to = now < 0 ? (free >= 0 ? free : r.s.indexOf(null)) : free >= 0 ? free : now;
        if (to >= 0 && (to !== now || r.s[now]?.n !== n)) { if (now >= 0) r.s[now] = null; r.s[to] = { id, n }; void this.tell({ r }); }
      }
    }
    if (r?.go) {
      const chair = r.s.findIndex((x) => x?.id === id);
      if (chair >= 0 && b.p) this.pairs?.take(chair, b.p);
      if (chair >= 0 && b.res && (b.r?.no ?? r.no) === r.no) this.merge(chair, b.res);
      this.go();
    }
    this.h.changed();
  }
  private learn(from: string, r: Roster) {
    const v = this.v;
    if (v.host || !Array.isArray(r.s) || r.s.length !== 4 || r.k !== this.kind || !/^\d+\+\d+$/.test(r.tc)) return;
    if (v.r ? r.h !== v.r.h : false) return;
    if (from !== r.h && !(r.go && r.s.some((x) => x?.id === from))) return;
    const s = r.s.map((x) => x && { id: String(x.id), n: clean(x.n) }), old = v.r;
    if (old?.go && (!r.go || r.no <= old.no)) return;
    if (old?.go && s.some((x, i) => x?.id !== old.s[i]?.id)) return;
    v.r = { h: r.h, k: r.k, tc: r.tc, s, go: !!r.go, no: Number(r.no) || 1 };
    if (old?.go) { v.res = {}; v.own = []; v.ok = -1; }
    this.full = this.me < 0 && (v.r.go || s.every(Boolean));
    if (this.want !== undefined && s[this.want]?.id) this.want = undefined;
    if (v.r.go && this.me >= 0) this.open();
  }
  /** What the two who played say counts. What others pass on only fills a gap. */
  private merge(chair: number, res: CupResults) {
    const me = this.me;
    for (let i = 0; i < 6; i++) {
      const x = res[i]; if (!x || !['w', 'b', 'd'].includes(x)) continue;
      const played = CUP[i].includes(chair), mine = CUP[i].includes(me);
      if (this.v.own.includes(i) || (this.v.res[i] && !played)) continue;
      if (mine && this.h.playing(i) && x !== 'd' && CUP[i][x === 'w' ? 0 : 1] !== me) continue;
      this.v.res[i] = x; if (played) this.v.own.push(i);
    }
  }
  private open() {
    const r = this.v.r!; this.since = Date.now();
    if (this.kind === '2v2' && !this.pairs) {
      const [m, inc] = r.tc.split('+').map(Number);
      this.pairs = new Pairs({ me: this.me, base: m * 60, inc, from: this.v.pairs, out: (p) => { if (this.pairs) this.v.pairs = this.pairs.s; void this.tell({ p }); }, changed: () => { if (this.pairs) { this.v.pairs = this.pairs.s; this.h.changed(); } } });
      this.h.board(this.driver());
    }
  }
  /** Both sit down for a cup game at the same moment, so that nobody's clock runs while they are still away. */
  private go() {
    const g = this.v.r?.go && this.kind === 'cup' ? this.view() : null; if (!g || g.game < 0 || this.v.res[g.game] || this.h.playing(g.game)) return;
    const foe = g.seats[g.rival]!; if (g.ok < g.round || foe.ok < g.round || !foe.here) return;
    this.h.match(`${this.v.code}:${g.no}:${g.game}`, g.game, foe.id, foe.name, CUP[g.game][0] === g.me ? 'w' : 'b', g.tc);
  }

  sit(i: number) { const r = this.v.r; if (!r || r.go || r.s[i]) return; if (this.v.host) { const k = this.me; r.s[i] = r.s[k]; r.s[k] = null; } else this.want = i; this.beat(); }
  start() { const r = this.v.r; if (!this.v.host || !r || r.go || r.s.some((x) => !x || !this.here(x.id))) return; r.go = true; this.open(); this.beat(); }
  ready() { this.v.ok = this.round; this.since = Date.now(); this.beat(); }
  report(i: number, x: Colour | 'd') { if (this.v.own.includes(i) && this.v.res[i] === x) return; this.v.res[i] = x; this.v.own.push(i); this.since = Date.now(); this.beat(); }
  takePoint() { const g = this.view(); if (g.absent) this.report(g.game, CUP[g.game][0] === g.me ? 'w' : 'b'); }
  anew() { const r = this.v.r; if (!this.v.host || !r || this.round < 3) return; r.no++; this.v.res = {}; this.v.own = []; this.v.ok = -1; this.beat(); }
  rename() { const r = this.v.r, k = this.me; if (this.v.host && r && !r.go && k >= 0) r.s[k]!.n = this.h.name(); }
  leave(bye = true) { if (bye) void this.tell({ bye: 1 }); this.timers.forEach(clearInterval); this.un(); }

  private driver(): Driver {
    const p = this.pairs!, r = this.v.r!, name = (i: number) => r.s[i]!.n, pair = (c: Colour) => [0, 1, 2, 3].filter((i) => p.side(i) === c).sort((a, b) => ((a + p.s.g - 1) % 4) - ((b + p.s.g - 1) % 4));
    return {
      table: (): Table => ({
        key: `four:${this.tag}:${p.s.g}`, via: 'checkmate', me: p.mine, line: p.s.line, names: { w: { name: pair('w').map(name).join(' + ') }, b: { name: pair('b').map(name).join(' + ') } },
        four: { teams: { w: pair('w'), b: pair('b') }, names: r.s.map((x) => x!.n), me: p.me, next: p.next, can: p.canMove, away: [0, 1, 2, 3].map((i) => p.away(i)), again: p.s.again.filter(Boolean).length },
        clock: { w: p.s.clock[0], b: p.s.clock[1] }, since: p.ticking ? p.s.since : null, base: p.base, inc: p.inc, over: p.s.over, offer: p.offered, again: p.s.again[p.me] ? 'mine' : p.s.again.some(Boolean) ? 'theirs' : null,
        away: false, claim: p.claimable, connected: wire.up > 0, fault: p.fault ? 'A move that breaks the rules was refused.' : '', said: p.shout,
      }),
      move: (u) => p.move(u), resign: () => p.resign(), abort: () => undefined, offer: () => p.offer(), decline: () => undefined, claim: () => p.claim(), say: (n) => p.say(n), rematch: () => p.rematch(), leave: () => this.h.ended(),
    };
  }
}
