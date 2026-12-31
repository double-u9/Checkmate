/** One game between two people, with no server to referee it. Each side keeps the whole game and sends the whole
 *  game, so a lost message costs nothing: the next one repairs it. Each side also checks the other: only the
 *  player whose turn it is may add a move, and only a legal one. */
import { Chess } from 'chess.js';

export type Colour = 'w' | 'b';
export type Ending = 'mate' | 'stalemate' | 'repetition' | 'material' | 'fifty' | 'resign' | 'time' | 'agreed' | 'left' | 'aborted';
export interface Result { won: Colour | null; by: Ending }
export interface Terms { base: number; inc: number; first: Colour; /** Points for fun, from the loser to the winner. */ stake?: number; /** One move a day: every move gives a whole new day. */ daily?: boolean; /** A game in a cup: White's clock runs from the start, and it cannot be called off. */ cup?: number }
/** What travels. g: game number, m: moves, c: clocks, d: draw offered at, e: draw declined at, x: wants a rematch, s: reaction. */
export interface Snap { g: number; m: string; c: [number, number]; /** When the clock of the side to move started. */ at?: number; r?: Result; d?: number; e?: number; x?: 1; s?: [number, number]; n: string }
export interface DuelState {
  g: number; line: string[]; clock: [number, number]; since: number; over: Result | null;
  offer: number; theirOffer: number; declined: number; theyDeclined: number; again: boolean; theirAgain: boolean;
  said: [number, number]; heard: [number, number]; seen: number; peer: string; fault: string;
}
export const AWAY = 9_000, GONE = 45_000, GRACE = 2_500;
export const other = (c: Colour): Colour => (c === 'w' ? 'b' : 'w');
const at = (c: Colour) => (c === 'w' ? 0 : 1);

export function replay(line: string[]): Chess {
  const c = new Chess();
  for (const m of line) c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return c;
}
export function natural(c: Chess): Result | null {
  if (c.isCheckmate()) return { won: other(c.turn()), by: 'mate' };
  if (c.isStalemate()) return { won: null, by: 'stalemate' };
  if (c.isInsufficientMaterial()) return { won: null, by: 'material' };
  if (c.isThreefoldRepetition()) return { won: null, by: 'repetition' };
  return c.isDraw() ? { won: null, by: 'fifty' } : null;
}

export class Duel {
  s: DuelState;
  readonly terms: Terms;
  /** Your colour in the first game. Colours swap at every rematch. */
  readonly seat: Colour;
  private readonly name: string;
  private readonly out: (snap: Snap) => void;
  private readonly now: () => number;
  private readonly changed: () => void;
  private lastSent = 0;

  constructor(o: { terms: Terms; seat: Colour; name: string; peer?: string; out: (s: Snap) => void; changed?: () => void; now?: () => number; from?: DuelState }) {
    this.terms = o.terms; this.seat = o.seat; this.name = o.name; this.out = o.out;
    this.changed = o.changed ?? (() => undefined); this.now = o.now ?? Date.now;
    this.s = o.from ?? { ...this.fresh(1), said: [0, 0], heard: [0, 0], seen: this.now(), peer: o.peer ?? 'Opponent', fault: '' };
  }
  private fresh(g: number) {
    const t = this.terms.base * 1000;
    return { g, line: [], clock: [t, t] as [number, number], since: this.now(), over: null, offer: 0, theirOffer: 0, declined: 0, theyDeclined: 0, again: false, theirAgain: false };
  }
  get me(): Colour { return this.s.g % 2 ? this.seat : other(this.seat); }
  get turn(): Colour { return this.s.line.length % 2 ? 'b' : 'w'; }
  /** Clocks start once both players have moved. */
  get ticking() { return !this.s.over && (this.s.line.length >= 2 || !!this.terms.cup); }
  left(c: Colour): number { return this.s.clock[at(c)] - (this.ticking && this.turn === c ? this.now() - this.s.since : 0); }
  get offered(): 'mine' | 'theirs' | null {
    const n = this.s.line.length;
    if (this.s.over) return null;
    return this.s.theirOffer && n <= this.s.theirOffer && this.s.declined < this.s.theirOffer ? 'theirs' : this.s.offer && n <= this.s.offer && this.s.theyDeclined < this.s.offer ? 'mine' : null;
  }
  get quiet() { return this.now() - this.s.seen; }

  private set(p: Partial<DuelState>, tell = true) { this.s = { ...this.s, ...p }; if (tell) this.send(); this.changed(); }
  send() {
    const s = this.s; this.lastSent = this.now();
    this.out({ g: s.g, m: s.line.join(' '), c: s.clock, ...(this.terms.daily && { at: s.since }), n: this.name, ...(s.over && { r: s.over }), ...(s.offer && { d: s.offer }), ...(s.declined && { e: s.declined }), ...(s.again && { x: 1 as const }), ...(s.said[0] && { s: s.said }) });
  }
  private settle(by: Ending, won: Colour | null, tell = true) { if (!this.s.over) this.set({ over: { won, by }, clock: [Math.max(0, this.left('w')), Math.max(0, this.left('b'))] }, tell); }

  move(uci: string): boolean {
    if (this.s.over || this.turn !== this.me) return false;
    const c = replay(this.s.line);
    let m; try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return false; }
    const left = this.left(this.me);
    if (left <= 0 && !this.terms.daily) { this.tick(); return false; }
    const clock: [number, number] = [...this.s.clock];
    clock[at(this.me)] = this.terms.daily ? this.terms.base * 1000 : left + (this.ticking ? this.terms.inc * 1000 : 0);
    this.set({ line: [...this.s.line, m.from + m.to + (m.promotion ?? '')], clock, since: this.now(), over: natural(c), declined: this.offered === 'theirs' ? this.s.theirOffer : this.s.declined });
    return true;
  }
  resign() { this.settle('resign', other(this.me)); }
  abort() { if (!this.terms.cup && this.s.line.length < 2) this.settle('aborted', null); }
  offer() { if (this.offered === 'theirs') this.settle('agreed', null); else if (!this.s.over && this.s.line.length > 1) this.set({ offer: this.s.line.length + 1 }); }
  decline() { if (this.offered === 'theirs') this.set({ declined: this.s.theirOffer }); }
  claim() { if (this.terms.daily) { if (this.ticking && this.turn !== this.me && this.left(this.turn) <= 0) this.settle('time', this.me); return; } if (this.quiet > GONE && (this.s.line.length > 1 || this.terms.cup)) this.settle('left', this.me); }
  say(what: number) { this.set({ said: [this.s.said[0] + 1, what] }); }
  rematch() { if (this.s.over && !this.s.again) { this.set({ again: true }); if (this.s.theirAgain) this.next(); } }
  private next() { this.set({ ...this.fresh(this.s.g + 1) }); }

  /** Call often. Runs the clocks, and says "still here" when nothing else was sent. */
  tick(beat = 4_000) {
    if (this.ticking) {
      const t = this.turn, left = this.left(t), rival = other(t);
      if (left <= (t === this.me ? 0 : -GRACE)) {
        // A lone king cannot win on time.
        const bare = !replay(this.s.line).board().flat().some((p) => p && p.color === rival && p.type !== 'k');
        this.settle('time', bare ? null : rival);
      }
    }
    if (this.now() - this.lastSent > beat) this.send();
  }

  take(n: Snap): void {
    const s = this.s, gap = this.quiet;
    if (typeof n?.g !== 'number' || typeof n.m !== 'string' || !Array.isArray(n.c)) return;
    s.seen = this.now(); s.peer = String(n.n ?? s.peer).slice(0, 24);
    if (Array.isArray(n.s) && n.s[0] !== s.heard[0]) s.heard = [Number(n.s[0]), Number(n.s[1])];
    if (n.g === s.g + 1 && s.over && s.again) { this.set({ ...this.fresh(n.g) }, false); return this.take(n); }
    if (n.g !== s.g) { if (n.g < s.g) this.nudge(); return this.changed(); }
    s.theirAgain = !!n.x; s.theyDeclined = Number(n.e) || 0;
    const theirs = n.m ? n.m.split(' ') : [];
    const same = s.line.every((m, i) => i >= theirs.length || theirs[i] === m);
    if (!same || theirs.length > s.line.length + 1 || (theirs.length > s.line.length && (this.turn === this.me))) { s.fault = 'refused'; this.nudge(); return this.changed(); }
    if (theirs.length > s.line.length && !s.over) {
      const uci = theirs[theirs.length - 1], c = replay(s.line);
      try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); }
      catch { s.fault = 'refused'; this.nudge(); return this.changed(); }
      const i = at(this.turn), most = s.clock[i] + (this.ticking ? this.terms.inc * 1000 : 0), clock: [number, number] = [...s.clock];
      const since = this.terms.daily && Number(n.at) ? Math.min(this.now(), Math.max(s.since, Number(n.at))) : this.now();
      if (this.terms.daily) clock[i] = this.terms.base * 1000; else clock[i] = Math.max(0, Math.min(most, Number(n.c[i]) || 0));
      this.s = { ...this.s, line: [...s.line, uci], clock, since, over: natural(c), fault: '' };
    } else if (theirs.length < s.line.length) this.nudge();
    this.s.theirOffer = Number(n.d) || 0;
    if (n.r && JSON.stringify(n.r) !== JSON.stringify(this.s.over) && this.fair(n.r, gap)) {
      if (!this.s.over || JSON.stringify(n.r) < JSON.stringify(this.s.over)) this.s = { ...this.s, over: { won: n.r.won, by: n.r.by }, clock: [Math.max(0, this.left('w')), Math.max(0, this.left('b'))] };
    }
    this.changed();
    if (this.s.over && this.s.again && this.s.theirAgain) this.next();
  }
  private nudge() { if (this.now() - this.lastSent > 700) this.send(); }

  /** Whether the other side may end the game this way. */
  private fair(r: Result, gap: number): boolean {
    const me = this.me, len = this.s.line.length;
    if (r.by === 'resign') return r.won === me;
    if (r.by === 'aborted') return !this.terms.cup && len < 2 && r.won === null;
    if (r.by === 'agreed') return r.won === null && this.s.offer > 0 && len <= this.s.offer + 1;
    if (r.by === 'time') return r.won === me || ((len > 1 || !!this.terms.cup) && (this.turn === me ? this.left(me) < 3_000 : gap > 5_000));
    if (r.by === 'left') return r.won === me || gap > GONE / 2;
    return false; // the rest is read off the board
  }
}
