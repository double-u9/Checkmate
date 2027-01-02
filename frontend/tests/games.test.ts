import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/core/classics.ts';
import { openingLookup } from '../src/core/openings.ts';
import { reviewGame, toMoves } from '../src/core/review.ts';
import { pool } from './engine-node.ts';

const book = openingLookup(JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8')));
const engine = pool(4);
after(() => engine.close());

async function review(pgn: string, useBook = true, nodes = 150_000) {
  const g = new Chess();
  g.loadPgn(pgn);
  const r = await reviewGame(toMoves(g), engine, { nodes, book: useBook ? book : undefined });
  const at = (n: number, side = 'w') => r.moves[(n - 1) * 2 + (side === 'w' ? 0 : 1)];
  return { r, at };
}
const classic = (id: string) => CLASSICS.find((c) => c.id === id)!.pgn;

test('every classic is a legal game', () => {
  for (const c of CLASSICS) { const g = new Chess(); g.loadPgn(c.pgn); assert.ok(g.history().length > 10, c.id); }
});

test('Opera Game: the queen sacrifice is Brilliant and the reply is Forced', async () => {
  const { r, at } = await review(classic('opera'));
  assert.equal(at(16).san, 'Qb8+');
  assert.equal(at(16).rating, 'brilliant');
  assert.match(at(16).explanation, /gives up the queen.*mate/);
  assert.equal(at(16, 'b').rating, 'forced');
  assert.equal(at(1).rating, 'book');
  assert.ok(r.white.accuracy > r.black.accuracy + 5);
  assert.ok(r.keyMoments.includes(31));
});

test('Game of the Century: 17...Be6 is Brilliant and 18.Bxb6 is a mistake', async () => {
  const { at } = await review(classic('century'));
  assert.equal(at(17, 'b').rating, 'brilliant');
  assert.equal(at(17, 'b').explanation.includes('queen'), true);
  assert.ok(['mistake', 'blunder'].includes(at(18).rating));
});

test('Lasker: the double bishop sacrifice is Brilliant twice', async () => {
  const { at } = await review(classic('lasker'));
  assert.equal(at(15).rating, 'brilliant');
  assert.equal(at(17).rating, 'brilliant');
});

test('Blackburne Shilling trap is Tricky when it is not treated as theory', async () => {
  const { at } = await review('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 *', false, 800_000);
  // 3...Nd4 costs about nine points, one short of a Mistake, so a short search can fall on either side.
  assert.equal(at(3, 'b').rating, 'tricky');
  assert.match(at(3, 'b').explanation, /Nxe5 runs into Qg5/);
});

test('A quiet game has no Brilliant moves', async () => {
  const { r } = await review('1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. cxd5 exd5 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 8. Nf3 Re8 9. O-O c6 10. Qc2 Nf8 11. Rab1 a5 12. a3 g6 13. b4 axb4 14. axb4 Ne6 15. Bh4 Ng7 1/2-1/2');
  assert.equal(r.white.counts.brilliant + r.black.counts.brilliant, 0);
  assert.equal(r.white.counts.blunder + r.black.counts.blunder, 0);
});

test('the same game gets the same review every time', async () => {
  const a = await review(classic('opera')), b = await review(classic('opera'));
  // 15...Nxd7 walks into mate in two. A short search calls it best; the next position shows it is not.
  assert.equal(a.at(15, 'b').san, 'Nxd7');
  assert.ok(!['best', 'forced', 'great'].includes(a.at(15, 'b').rating), a.at(15, 'b').rating);
  assert.match(a.at(15, 'b').explanation, /Qb8\+, which forces mate in 2/);
  assert.deepEqual(a.r.moves.map((m) => [m.rating, m.loss]), b.r.moves.map((m) => [m.rating, m.loss]));
});

test("Fool's mate: 2.g4 is a Blunder and the mate is Best, not Book", async () => {
  const { at } = await review('1. f3 e5 2. g4 Qh4# 0-1');
  assert.equal(at(2).rating, 'blunder');
  assert.equal(at(2, 'b').rating, 'best');
});
