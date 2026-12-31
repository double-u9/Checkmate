/** Two against two on one board. The four take turns, so ply 0, 1, 2, 3 belong to four different people, and
 *  partners share a clock. As with two players there is no referee: everyone keeps the whole game, repeats it, and
 *  takes a new move only from the person whose turn it was, or when two others agree that it was played. */
import { AWAY, GONE, GRACE, natural, other, replay, type Colour, type Result } from './duel.ts';

export interface PairSnap { g: number; m: string; c: [number, number]; r?: Result; d?: number; x?: 1; s?: [number, number] }
export interface PairState { g: number; line: string[]; clock: [number, number]; since: number; over: Result | null; offers: number[]; again: boolean[]; said: [number, number] }
const at = (c: Colour) => (c === 'w' ? 0 : 1);

export class Pairs {
  s: PairState;
  readonly me: number; readonly base: number; readonly inc: number;
  /** When each of the four was last heard. */
  seen: number[];
  /** The newest reaction of each side: a counter and what was said. */
  shout: Record<Colour, [number, number]> = { w: [0, 0], b: [0, 0] };
  fault = '';
  private heardSay: number[] = [0, 0, 0, 0];
  private claims: (PairSnap & { l: string[] } | null)[] = [null, null, null, null];
  private last = 0; private lastHeard: number;
  private readonly out: (s: PairSnap) => void; private readonly changed: () => void; private readonly now: () => number;

  constructor(o: { me: number; base: number; inc: number; out: (s: PairSnap) => void; changed?: () => void; now?: () => number; from?: PairState }) {
    this.me = o.me; this.base = o.base; this.inc = o.inc; this.out = o.out; this.changed = o.changed ?? (() => undefined); this.now = o.now ?? Date.now;
    this.s = o.from ?? { ...this.fresh(1), said: [0, 0] };
    this.seen = [0, 0, 0, 0].map(() => this.now()); this.lastHeard = this.now();
  }
  private fresh(g: number) { const t = this.base * 1000; return { g, line: [], clock: [t, t] as [number, number], since: this.now(), over: null, offers: [0, 0, 0, 0], again: [false, false, false, false] }; }
  /** Whose ply it is. Every new game moves everyone one place on, so sides swap and somebody else begins. */
  chair(ply: number) { return (((ply - (this.s.g - 1)) % 4) + 4) % 4; }
  side(chair: number): Colour { return (chair + this.s.g - 1) % 2 ? 'b' : 'w'; }
  get mine() { return this.side(this.me); }
  get turn(): Colour { return this.s.line.length % 2 ? 'b' : 'w'; }
  get next() { return this.chair(this.s.line.length); }
  quiet(c: number) { return c === this.me ? 0 : this.now() - this.seen[c]; }
  away(c: number) { return this.quiet(c) > AWAY; }
  /** Your turn, or your partner's while they are gone. */
  get canMove() { return !this.s.over && (this.next === this.me || (this.next === (this.me + 2) % 4 && this.quiet(this.next) > GONE)); }
  get ticking() { return !this.s.over && this.s.line.length >= 4; }
  left(c: Colour) { return this.s.clock[at(c)] - (this.ticking && this.turn === c ? this.now() - this.s.since : 0); }
  get claimable() { return !this.s.over && this.s.line.length > 1 && [1, 3].every((k) => this.quiet((this.me + k) % 4) > GONE); }
  private wants(c: Colour) { return this.s.offers.some((d, i) => d > 0 && this.side(i) === c && this.s.line.length <= d); }
  get offered(): 'mine' | 'theirs' | null { return this.s.over ? null : this.wants(this.mine) ? 'mine' : this.wants(other(this.mine)) ? 'theirs' : null; }

  send() {
    const s = this.s; this.last = this.now();
    this.out({ g: s.g, m: s.line.join(' '), c: s.clock, ...(s.over && { r: s.over }), ...(s.offers[this.me] && { d: s.offers[this.me] }), ...(s.again[this.me] && { x: 1 as const }), ...(s.said[0] && { s: s.said }) });
  }
  private set(p: Partial<PairState>, tell = true) { this.s = { ...this.s, ...p }; if (tell) this.send(); this.changed(); }
  private settle(by: Result['by'], won: Colour | null, tell = true) { if (!this.s.over) this.set({ over: { won, by }, clock: [Math.max(0, this.left('w')), Math.max(0, this.left('b'))] }, tell); }
  private add(uci: string, clock: [number, number]): boolean {
    const c = replay(this.s.line);
    let m; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return false; }
    this.s = { ...this.s, line: [...this.s.line, m.from + m.to + (m.promotion ?? '')], clock, since: this.now(), over: natural(c) };
    return true;
  }
  move(uci: string): boolean {
    if (!this.canMove) return false;
    const left = this.left(this.turn); if (left <= 0) { this.tick(); return false; }
    const clock: [number, number] = [...this.s.clock]; clock[at(this.turn)] = left + (this.ticking ? this.inc * 1000 : 0);
    if (!this.add(uci, clock)) return false;
    this.send(); this.changed(); return true;
  }
  resign() { this.settle('resign', other(this.mine)); }
  offer() { if (this.s.over || this.s.line.length < 4) return; const offers = [...this.s.offers]; offers[this.me] = this.s.line.length + 2; this.set({ offers }); this.agree(); }
  private agree() { if (this.wants('w') && this.wants('b')) this.settle('agreed', null); }
  claim() { if (this.claimable) this.settle('left', this.mine); }
  say(what: number) { this.shout[this.mine] = [this.shout[this.mine][0] + 1, what]; this.set({ said: [this.s.said[0] + 1, what] }); }
  rematch() { if (!this.s.over || this.s.again[this.me]) return; const again = [...this.s.again]; again[this.me] = true; this.set({ again }); this.renew(); }
  private renew() { if (this.s.over && this.s.again.every(Boolean)) { this.claims = [null, null, null, null]; this.set(this.fresh(this.s.g + 1)); } }

  tick(beat = 3_500) {
    if (this.ticking) {
      const t = this.turn, rival = other(t);
      if (this.left(t) <= (this.next === this.me ? 0 : -GRACE)) this.settle('time', replay(this.s.line).board().flat().some((p) => p && p.color === rival && p.type !== 'k') ? rival : null);
    }
    if (this.now() - this.last > beat) this.send();
  }
  private nudge() { if (this.now() - this.last > 700) this.send(); }

  take(from: number, n: PairSnap) {
    if (from === this.me || typeof n?.g !== 'number' || typeof n.m !== 'string' || !Array.isArray(n.c)) return;
    const gap = this.now() - this.lastHeard, before = this.quiet(from);
    this.lastHeard = this.seen[from] = this.now();
    if (Array.isArray(n.s) && Number(n.s[0]) !== this.heardSay[from]) { this.heardSay[from] = Number(n.s[0]); const c = this.side(from); this.shout[c] = [this.shout[c][0] + 1, Number(n.s[1])]; }
    // They can only be one game on if they saw all four ask for it.
    if (n.g === this.s.g + 1 && this.s.over && this.s.again[this.me]) { this.claims = [null, null, null, null]; this.set(this.fresh(n.g), false); }
    if (n.g !== this.s.g) { if (n.g < this.s.g) this.nudge(); return this.changed(); }
    const l = n.m ? n.m.split(' ') : [];
    this.claims[from] = { ...n, l };
    const offers = [...this.s.offers], again = [...this.s.again]; offers[from] = Number(n.d) || 0; again[from] = !!n.x; this.s = { ...this.s, offers, again };
    this.grow(before);
    if (l.length < this.s.line.length) this.nudge();
    if (n.r && !this.s.over && this.fair(from, n.r, gap)) this.s = { ...this.s, over: { won: n.r.won, by: n.r.by }, clock: [Math.max(0, this.left('w')), Math.max(0, this.left('b'))] };
    this.changed();
    if (!this.s.over) this.agree(); this.renew();
  }
  /** Adds every move that can be trusted by now. */
  private grow(gone: number) {
    this.fault = '';
    for (let guard = 0; guard < 1000 && !this.s.over; guard++) {
      const p = this.s.line.length, author = this.chair(p), partner = (author + 2) % 4;
      const says = this.claims.map((c) => (c && c.l.length > p && this.s.line.every((m, i) => c.l[i] === m) ? c.l[p] : null));
      const agreed = says.find((m, i) => m && says.some((o, k) => k !== i && o === m));
      const uci = (author !== this.me && says[author]) || agreed || (author !== this.me && says[partner] && (this.quiet(author) > GONE / 2 || gone > GONE / 2) ? says[partner] : null);
      if (!uci) break;
      const by = this.claims.find((c) => c?.l[p] === uci && c.l.length === p + 1) ?? this.claims.find((c) => c?.l[p] === uci)!;
      const i = p % 2, clock: [number, number] = [...this.s.clock]; clock[i] = Math.max(0, Math.min(clock[i] + (this.ticking ? this.inc * 1000 : 0), Number(by.c[i]) || 0));
      if (!this.add(uci, clock)) { this.fault = 'refused'; break; }
    }
    // A partner moved for somebody who came back in the same second: the board that two others share is the right one.
    const lines = this.claims.map((c) => c?.l.join(' ')), i = lines.findIndex((x, k) => x && lines.indexOf(x) !== k);
    if (i >= 0 && !this.s.over) { const l = this.claims[i]!.l, mine = this.s.line; if (l.length >= mine.length && mine.some((m, k) => l[k] !== m)) { try { const c = replay(l); this.s = { ...this.s, line: l, clock: this.claims[i]!.c, since: this.now(), over: natural(c) }; } catch { this.fault = 'refused'; } } }
  }
  private fair(from: number, r: Result, gap: number) {
    const mine = this.mine;
    if (r.by === 'resign') return r.won === other(this.side(from)) || r.won === mine;
    if (r.by === 'time') return r.won === mine || (this.ticking && (this.turn === mine ? this.left(mine) < 3_000 : gap > 5_000));
    if (r.by === 'left') return r.won === mine || gap > GONE / 2;
    if (r.by === 'agreed') return r.won === null && this.s.offers.some((d, i) => d > 0 && this.side(i) === mine);
    return false;
  }
}

/* A cup for four: everyone plays everyone, two games at a time */
/** White and Black of the six games. Games 0 and 1 are the first round, and so on. */
export const CUP: [number, number][] = [[0, 1], [2, 3], [1, 2], [3, 0], [0, 2], [1, 3]];
export type CupResults = Record<number, Colour | 'd'>;
export const cupGame = (chair: number, round: number) => [round * 2, round * 2 + 1].find((i) => CUP[i].includes(chair))!;
export const roundDone = (res: CupResults, round: number) => round < 0 || [round * 2, round * 2 + 1].every((i) => res[i]);
export interface Standing { chair: number; points: number; won: number; played: number; place: number }
/** Points, then the game between the two, then wins. Whoever is still level shares the place. */
export function standings(res: CupResults): Standing[] {
  const all = [0, 1, 2, 3].map((chair) => {
    let points = 0, won = 0, played = 0;
    CUP.forEach(([w, b], i) => { const r = res[i]; if (!r || (w !== chair && b !== chair)) return; played++; if (r === 'd') points += 0.5; else if ((r === 'w' ? w : b) === chair) { points++; won++; } });
    return { chair, points, won, played, place: 0 };
  });
  const duel = (a: number, b: number) => { const i = CUP.findIndex((g) => g.includes(a) && g.includes(b)), r = res[i]; return !r || r === 'd' ? 0 : (r === 'w' ? CUP[i][0] : CUP[i][1]) === a ? -1 : 1; };
  // The game between two only decides when exactly two are level: three can beat each other in a circle.
  const level = (p: number) => all.filter((x) => x.points === p).length;
  const by = (a: Standing, b: Standing) => b.points - a.points || (level(a.points) === 2 ? duel(a.chair, b.chair) : 0) || b.won - a.won;
  all.sort(by); all.forEach((x, i) => { x.place = i && by(all[i - 1], x) === 0 ? all[i - 1].place : i + 1; });
  return all;
}
