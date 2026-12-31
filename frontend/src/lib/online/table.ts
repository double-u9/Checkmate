/** What the screen needs to know about a live game, whichever way it is played. */
import { Chess } from 'chess.js';
import { replay, type Colour, type Result } from './duel';

export interface Player { name: string; rating?: number }
export interface Table {
  /** The other player's id, for the record between the two. */ rival?: string; /** One move a day. */ daily?: boolean; code?: string; /** The last change is with the relays. */ sent?: boolean; /** Nobody sits opposite yet. */ waiting?: boolean; /** The number of this game in a cup, from 1. */ cup?: number;
  /** Two against two: the chairs of each side in the order they move, who is on the move, and whether that is you. */ four?: { teams: Record<Colour, number[]>; names: string[]; me: number; next: number; can: boolean; away: boolean[]; again: number };
  stake?: number; /** How many friends are looking on. */ eyes?: number; /** You are one of them. */ watching?: boolean; key: string; via: 'checkmate' | 'lichess'; me: Colour; names: Record<Colour, Player>;
  /** Moves as from-to squares. */
  line: string[];
  clock: Record<Colour, number>; since: number | null; base: number; inc: number;
  over: Result | null; offer: 'mine' | 'theirs' | null; again: 'mine' | 'theirs' | null;
  /** How long nothing has been heard from the other player, and whether the game can be claimed. */
  away: boolean; claim: boolean; connected: boolean;
  fault: string; said: Partial<Record<Colour, [number, number]>>; url?: string;
}
export interface Driver {
  table(): Table;
  move(uci: string): boolean; resign(): void; abort(): void; offer(): void; decline(): void; claim(): void;
  say?(what: number): void; rematch(): void; leave(): void;
}
export const SAY = [['N', 'Good luck'], ['Q', 'Beautiful'], ['B', 'Did not see that'], ['P', 'Ouch'], ['R', 'Let me think'], ['K', 'Good game']] as const;
export const HOW: Record<string, string> = { mate: 'by checkmate', stalemate: 'by stalemate', repetition: 'by repetition', material: 'not enough pieces to mate', fifty: 'by the fifty-move rule', resign: 'by resignation', time: 'on time', agreed: 'by agreement', left: 'the other player left', aborted: 'the game was called off' };
export const showClock = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  if (s >= 3600) return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}h`;
  return s < 10 ? s.toFixed(1) : `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
};
export function pgnOf(t: Table): string {
  const g: Chess = replay(t.line);
  const h = (k: string, v?: string) => v && g.setHeader(k, v);
  h('Event', t.via === 'lichess' ? 'Online game on Lichess' : 'Online game on Checkmate'); h('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
  h('White', t.names.w.name); h('Black', t.names.b.name); h('WhiteElo', t.names.w.rating?.toString()); h('BlackElo', t.names.b.rating?.toString());
  h('TimeControl', `${t.base}+${t.inc}`);
  h('Result', !t.over ? '*' : t.over.won === 'w' ? '1-0' : t.over.won === 'b' ? '0-1' : '1/2-1/2');
  return g.pgn();
}
