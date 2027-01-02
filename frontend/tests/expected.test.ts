/** Positions whose rating can be worked out by hand, rated by the real engine at the usual depth.
 *  Each line gives the moves up to and with the one that is rated, the answer, and why it has to be that. */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { openingLookup } from '../src/core/openings.ts';
import { reviewGame, toMoves } from '../src/core/review.ts';
import type { Rating } from '../src/core/types.ts';
import { pool } from './engine-node.ts';

const engine = pool(4); after(() => engine.close());
const book = openingLookup(JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8')));
type Case = { why: string; moves: string; want: Rating; fen?: string; book?: boolean };
const CASES: Case[] = [
  // Brilliant: a piece is given up, it works, and the game was open until then.
  { why: 'Legal’s mate: the queen is left hanging, and taking it is mate in two', moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5', want: 'brilliant' },
  { why: 'smothered mate: the queen is given up for a mate in two', fen: '2r2r1k/6pp/q6N/3Q4/8/8/5PPP/6K1 w - - 0 1', moves: 'Qg8+', want: 'brilliant' },
  { why: 'giving up the queen for nothing is not brilliant', moves: 'e4 e5 Qh5 Nc6 Qxf7+', want: 'blunder' },
  { why: 'giving up a rook when everything wins is only best', fen: '6k1/5ppp/8/8/8/8/1R3PPP/RQ4K1 w - - 0 1', moves: 'Rb8#', want: 'best' },
  // Great: one move only, and it has to be found.
  { why: 'only keeping the opposition draws the pawn ending', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', moves: 'Ke7', want: 'great' },
  { why: 'the same ending, one square off', fen: '4k3/8/8/4K3/4P3/8/8/8 b - - 0 1', moves: 'Kd7', want: 'blunder' },
  { why: 'castling gives check and wins the rook, and nothing else wins', fen: '3k4/8/8/8/8/8/1r6/R3K3 w Q - 0 1', moves: 'O-O-O+', want: 'great' },
  { why: 'taking a piece that hangs is the only good move, but an obvious one', moves: 'e4 e5 Nf3 Qg5 Nxg5', want: 'best' },
  // Best, and what shares its place.
  { why: 'checkmate is always best', moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', want: 'best' },
  // Forced.
  { why: 'one legal move, even though it loses', fen: '4R1k1/5pp1/7p/8/8/8/5PPP/6K1 b - - 0 1', moves: 'Kh7', want: 'forced' },
  { why: 'taking the queen back is the only sensible move', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qf6 Nxc6 Qxc6 Qd5 Qxd5 exd5', want: 'forced' },
  // Book.
  { why: 'a known opening', moves: 'e4 c5 Nf3 d6 d4', want: 'book', book: true },
  { why: 'a named gambit that loses by force is no excuse at the mate', moves: 'f3 e5 g4 Qh4#', want: 'best', book: true },
  // Tricky.
  { why: 'the Blackburne trap: Nxe5 is the natural answer and loses to Qg5', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4', want: 'tricky' },
  // Miss.
  { why: 'Black put the queen where the knight takes it, and White looked away', moves: 'e4 e5 Nf3 Qh4 Nc3', want: 'miss' },
  // Points.
  { why: 'walks into mate in one', moves: 'f3 e5 g4', want: 'blunder' },
  { why: 'stalemate throws away a whole queen', fen: '7k/8/6K1/8/8/8/5Q2/8 w - - 0 1', moves: 'Qf7', want: 'blunder' },
  { why: 'promoting to a queen is stalemate', fen: '8/5P1k/5K2/8/8/8/8/8 w - - 0 1', moves: 'f8=Q', want: 'blunder' },
  { why: 'promoting to a rook wins', fen: '8/5P1k/5K2/8/8/8/8/8 w - - 0 1', moves: 'f8=R', want: 'best' },
  { why: 'mate in one put off by a few moves still wins', fen: '6k1/5ppp/8/8/8/8/1R3PPP/RQ4K1 w - - 0 1', moves: 'h3', want: 'excellent' },
  { why: 'in a hopeless game no quiet move costs more than a point', fen: '6k1/5ppp/8/8/8/3q4/5PPP/6K1 w - - 0 1', moves: 'h3', want: 'excellent' },
  { why: 'but walking into mate in one is a slip even there', fen: '6k1/5ppp/8/8/8/3q4/5PPP/6K1 w - - 0 1', moves: 'Kh1', want: 'inaccuracy' },
];
for (const c of CASES) test(`${c.want}: ${c.why}`, async () => {
  const g = new Chess(c.fen); for (const m of c.moves.split(' ')) g.move(m);
  const r = await reviewGame(toMoves(g), engine, { nodes: 220_000, book: c.book ? book : undefined }), m = r.moves.at(-1)!;
  assert.equal(m.rating, c.want, `${m.san}: ${m.loss.toFixed(1)} of ${m.winBefore.toFixed(0)}, ${m.explanation}`);
});
