/** Openings to learn by heart: for each one your side, the idea, and the lines that matter. The tests check every move with the rules, and scripts/check-lines.ts with the engine. */
import { Chess } from 'chess.js';
import type { Side } from './types.ts';

export type Taste = 'attack' | 'calm' | 'simple';
export interface Line { name: string; moves: string[] }
export interface Repertoire { id: string; name: string; side: Side; /** The first move it answers, for Black. */ against?: 'e4' | 'd4'; taste: Record<Taste, number>; idea: string; lines: Line[] }
const R = (id: string, name: string, side: Side, against: Repertoire['against'], [attack, calm, simple]: number[], idea: string, lines: [string, string][]): Repertoire =>
  ({ id, name, side, against, taste: { attack, calm, simple }, idea, lines: lines.map(([n, m]) => ({ name: n, moves: m.split(' ') })) });

export const REPERTOIRES: Repertoire[] = [
  R('italian', 'Italian Game', 'w', undefined, [2, 2, 2], 'Your bishop looks at f7 from the start. You castle early and then open the centre with d4.', [
    ['The quiet main line', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6'],
    ['Black takes in the centre', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5 exd5 Nxd5'],
    ['Two knights', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3'],
    ['The careful bishop', 'e4 e5 Nf3 Nc6 Bc4 Be7 d4 d6 dxe5 dxe5 Qxd8+ Bxd8 Nc3'],
  ]),
  R('scotch', 'Scotch Game', 'w', undefined, [3, 1, 2], 'You open the centre on move three, so your pieces get out fast and Black has to answer real threats.', [
    ['The bishop comes out', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4'],
    ['The knight comes out', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4'],
    ['The early queen', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2'],
    ['Black trades at once', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5'],
  ]),
  R('vienna', 'Vienna Gambit', 'w', undefined, [4, 0, 2], 'You push the f-pawn on move three. If Black takes it without care, your centre rolls forward.', [
    ['The best answer', 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3'],
    ['Black takes the pawn', 'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 d6 d4 dxe5 Qe2'],
    ['Black protects', 'e4 e5 Nc3 Nf6 f4 d6 Nf3 Nc6 Bb5 Bd7 d3'],
    ['The other knight', 'e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bc5 f4 d6 Nf3'],
  ]),
  R('london', 'London System', 'w', undefined, [0, 3, 4], 'You build the same house against almost everything: bishop to f4, pawns on d4, e3 and c3. Easy to remember and hard to break.', [
    ['The mirror', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 c5 c3 Nc6 Nbd2'],
    ['The queen on b6', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Qb6 Qb3'],
    ['Against the king’s bishop', 'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7 O-O'],
    ['The active bishop', 'd4 d5 Bf4 Bf5 e3 e6 c4 Nf6 Nc3 Bd6 Nf3'],
  ]),
  R('queens-gambit', 'Queen’s Gambit', 'w', undefined, [1, 4, 1], 'You offer the c-pawn to pull Black’s centre away. You get space and a long, steady pressure.', [
    ['Black declines', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7 Qc2'],
    ['Black accepts', 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 dxc5'],
    ['The Slav', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O'],
    ['Black hits back', 'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Bg4 Bg2 Qd7 O-O'],
  ]),
  R('english', 'English Opening', 'w', undefined, [1, 4, 1], 'You take the centre from the side. The bishop on g2 looks across the whole board.', [
    ['The reversed Sicilian', 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3'],
    ['The symmetry', 'c4 c5 Nf3 Nf6 Nc3 Nc6 g3 g6 Bg2 Bg7 O-O O-O d4'],
    ['Black builds a wall', 'c4 e6 Nc3 d5 d4 Nf6 cxd5 exd5 Bg5 c6 e3'],
    ['The king’s bishop', 'c4 g6 Nc3 Bg7 g3 e5 Bg2 d6 d3 Nc6 Nf3'],
  ]),
  R('caro', 'Caro-Kann Defense', 'b', 'e4', [0, 4, 3], 'You support d5 with a pawn and free your light bishop before you close the door. Very hard to break.', [
    ['The classical line', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7'],
    ['The advance', 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Nd7 O-O Ne7'],
    ['The exchange', 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7'],
    ['Two knights', 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d4 dxe4 Nxe4 Nf6'],
  ]),
  R('french', 'French Defense', 'b', 'e4', [2, 3, 2], 'You let White take space and then attack the base of the chain with c5.', [
    ['The advance', 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4'],
    ['The pin', 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7 Qg4 O-O'],
    ['The knight on d2', 'e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6 Bb5 Bd6 O-O Nge7'],
    ['The exchange', 'e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O'],
  ]),
  R('dragon', 'Sicilian Dragon', 'b', 'e4', [4, 1, 0], 'Your bishop on g7 breathes fire down the long diagonal, and both sides attack a king.', [
    ['The great attack', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 O-O-O d5'],
    ['The quiet bishop', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be2 Bg7 O-O O-O Be3 Nc6'],
    ['The small centre', 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6'],
    ['The closed line', 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3 e5'],
  ]),
  R('two-knights', 'Open Game', 'b', 'e4', [2, 2, 3], 'You answer in the centre with e5, bring the knights out and castle. The oldest and most natural way.', [
    ['The Italian', 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O O-O'],
    ['The knight jumps', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Be2 h6'],
    ['The Spanish', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O'],
    ['The King’s Gambit', 'e4 e5 f4 d5 exd5 exf4 Nf3 Nf6 Bc4 Nxd5'],
  ]),
  R('kings-indian', 'King’s Indian Defense', 'b', 'd4', [4, 1, 1], 'You give White the centre and then storm the king’s side. Few openings end in so many mates.', [
    ['The classical line', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7'],
    ['The big pawns', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5'],
    ['The other bishop', 'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5'],
    ['Against the London', 'd4 Nf6 Bf4 g6 Nf3 Bg7 e3 O-O Be2 d6 h3 c5'],
  ]),
  R('slav', 'Slav Defense', 'b', 'd4', [1, 4, 2], 'You hold d5 with the c-pawn, and your light bishop stays free. Solid from the first move.', [
    ['The main line', 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O'],
    ['The exchange', 'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6 Nf3 Nc6 Bf4 Bf5 e3 e6'],
    ['The quiet e3', 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6 Nh4 Bg6'],
    ['Against the London', 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O'],
  ]),
  R('orthodox', 'Queen’s Gambit Declined', 'b', 'd4', [1, 3, 4], 'Pawn to d5, pawn to e6, knight, bishop, castle. The same five moves against nearly everything.', [
    ['The main line', 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6'],
    ['The exchange', 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7'],
    ['The Catalan', 'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4 Qc2 a6'],
    ['Against the London', 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 c5'],
  ]),
];

/** The questions a line asks: your moves in it, by their place. */
export const yours = (side: Side, moves: string[]) => moves.map((_, i) => i).filter((i) => (i % 2 === 0) === (side === 'w'));
export const lineKey = (id: string, moves: string[]) => `line:${id}:${moves.join('')}`;
/** The position before each move of a line, and after the last. */
export function walk(moves: string[]) { const g = new Chess(); return [{ fen: g.fen(), from: '', to: '', san: '' }, ...moves.map((s) => { const m = g.move(s); return { fen: m.after, from: m.from as string, to: m.to as string, san: m.san }; })]; }
/** Another of your lines that plays this move here is not a mistake, only a different road. */
export const alsoGood = (rep: Pick<Repertoire, 'lines'>, moves: string[], at: number, san: string) => rep.lines.some((l) => l.moves[at] === san && moves.slice(0, at).every((m, i) => l.moves[i] === m));

export interface Branch { san: string; ply: number; lines: number[]; next: Branch[] }
/** The lines as one tree. */
export function tree(lines: Line[]): Branch[] {
  const grow = (at: number, in_: number[]): Branch[] => {
    const by = new Map<string, number[]>();
    in_.forEach((n) => { const s = lines[n].moves[at]; if (s) by.set(s, [...(by.get(s) ?? []), n]); });
    return [...by].map(([san, ns]) => ({ san, ply: at + 1, lines: ns, next: grow(at + 1, ns) }));
  };
  return grow(0, lines.map((_, i) => i));
}

/* Which openings suit you. */
export interface Habits { games: number; /** Checks and captures among your moves, in per cent. */ sharp: number; long: number; castled: number; taste: Record<Taste, number> }
/** Reads your way of playing from the moves of your games. */
export function habits(games: { moves: string[]; side: Side }[]): Habits {
  let n = 0, sharp = 0, long = 0, castled = 0;
  for (const g of games) {
    const own = g.moves.filter((_, i) => (i % 2 === 0) === (g.side === 'w')); if (own.length < 8) continue;
    n++; sharp += own.filter((s) => /[x+#]/.test(s)).length / own.length; long += g.moves.length / 2; if (own.some((s) => s.startsWith('O-O'))) castled++;
  }
  if (!n) return { games: 0, sharp: 0, long: 0, castled: 0, taste: { attack: 0, calm: 0, simple: 0 } };
  const s = (sharp / n) * 100, l = long / n, c = (castled / n) * 100, clamp = (v: number) => Math.max(0, Math.min(1, v));
  return { games: n, sharp: Math.round(s), long: Math.round(l), castled: Math.round(c), taste: { attack: clamp((s - 18) / 20) * 0.7 + clamp((45 - l) / 25) * 0.3, calm: clamp((34 - s) / 20) * 0.5 + clamp((l - 25) / 25) * 0.5, simple: clamp((70 - c) / 70) * 0.6 } };
}
/** One opening for White and one for each first move against you, the closest to a taste. */
export function suited(t: Record<Taste, number>): Repertoire[] {
  const fit = (r: Repertoire) => r.taste.attack * t.attack + r.taste.calm * t.calm + r.taste.simple * t.simple;
  return ([['w', undefined], ['b', 'e4'], ['b', 'd4']] as const).map(([side, against]) => REPERTOIRES.filter((r) => r.side === side && r.against === against).sort((a, b) => fit(b) - fit(a))[0]);
}
