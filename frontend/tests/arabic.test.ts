import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/core/classics.ts';
import { reviewGame, toMoves } from '../src/core/review.ts';
import { scout } from '../src/core/scout.ts';
import { sayInArabic } from '../src/i18n/moves.ts';
import { pool } from './engine-node.ts';

const engine = pool(4);
after(() => engine.close());
/** Latin letters are fine inside the marks that keep moves and names reading from the left. */
const latin = (s: string) => /[a-z]/i.test(s.replace(/\u2066[^\u2069]*\u2069/g, ''));
const both = (en: string) => { for (const v of ['written', 'iraqi'] as const) { const ar = sayInArabic(en, v); assert.ok(ar, `no Arabic for: ${en}`); assert.ok(!latin(ar), `${en} -> ${ar}`); assert.doesNotMatch(ar, /undefined|[{}]/); } };

test('every explanation of the famous games is said in Arabic, in both voices', async () => {
  for (const c of CLASSICS) {
    const g = new Chess(); g.loadPgn(c.pgn);
    const r = await reviewGame(toMoves(g), engine, { nodes: 30_000 });
    r.moves.forEach((m) => both(m.explanation));
  }
});
test('every sentence written in the code has its Arabic', () => {
  const I = ['it is checkmate', 'it forks the king, queen and rook', 'it threatens Qxf7#', 'it takes back', 'it wins a knight', 'the pawn becomes a queen', 'it pins the knight on c6 to the king', 'it gives check', 'it attacks the rook on d8',
    'it brings the king to safety and a rook into play', 'it saves the bishop', 'it takes the pawn', 'it develops the knight', 'it takes space in the centre', 'it puts the rook on the open d-file'];
  const P = ['is mate', 'forces mate in 5', 'wins the queen', 'wins a rook', 'wins a piece', 'wins material', 'wins a pawn'];
  for (const i of I) { both(`The strongest move: ${i}.`); both(`${i[0].toUpperCase()}${i.slice(1)}.`); both(`c6 was stronger: ${i}.`); }
  for (const p of P) { both(`Black has Nxe4, which ${p}.`); both(`If dxc3, then Rd8# ${p}.`); both(`O-O was stronger: it ${p}.`); }
  for (const s of ['a winning position', 'the better position', 'a level game', 'the worse position', 'a losing position']) { both(`After exd8=Q+ White is left with ${s}.`); both(`The only sensible move. Anything else leads to ${s}.`); }
  both('Opening theory: Ruy Lopez: Morphy Defense, St. Petersburg.');
  for (const s of ['Nf3 is the best move.', 'Nf3 is what happened in the game.', 'Nf3 is just as strong as d4.', 'Nf3 is good too. d4 was a little stronger.', 'Nf3 lets the advantage go.', 'Nf3 gives something away.', 'The game was already lost, but Kh1 would have lasted longer.', 'This lets the game end in a draw.', 'Black had slipped, and the chance went by. e5 was stronger.']) both(s);
  assert.equal(sayInArabic('Some other sentence.', 'written'), undefined);
});
test('the notes of a scout report are said in Arabic', () => {
  const g = (white: string, black: string, result: string, opening: string) => ({ white, black, result, opening, pgn: '1. e4 e5 2. Nf3 Nc6 *' });
  const s = scout([...Array.from({ length: 12 }, () => g('Ann', 'Bob', '0-1', 'Vienna Game')), ...Array.from({ length: 12 }, () => g('Bob', 'Ann', '0-1', 'Ruy Lopez'))], 'Ann');
  assert.ok(s.notes.length >= 5); s.notes.forEach(both);
});
test('the voices differ, and moves stay readable from the left', () => {
  assert.equal(sayInArabic('Black has Nxe4, which wins a pawn.', 'written'), 'لدى الأسود النقلة \u2066Nxe4\u2069 التي تكسب بيدقاً.');
  assert.equal(sayInArabic('Black has Nxe4, which wins a pawn.', 'iraqi'), 'عند الأسود النقلة \u2066Nxe4\u2069 اللي تاخذ جندي.');
  assert.match(sayInArabic('White gives up the queen, and it works.', 'written')!, /بالوزير/);
});
