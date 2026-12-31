import test from 'node:test';
import assert from 'node:assert/strict';
import { likelyPlayer, namesIn, scout, type ScoutGame } from '../src/core/scout.ts';

const g = (white: string, black: string, result = '1-0', pgn = '1. e4 e5 2. Nf3 Nc6 *'): ScoutGame => ({ white, black, result, pgn });
test('the player is only guessed when one name is in every game', () => {
  assert.equal(likelyPlayer([g('Ann', 'Bob'), g('Cy', 'ann '), g('ANN', 'Di')]), 'Ann');
  assert.equal(likelyPlayer([g('Ann', 'Bob'), g('Bob', 'Ann')]), undefined, 'two names fit as well');
  assert.equal(likelyPlayer([g('Ann', 'Bob'), g('Ann', 'Cy'), g('Di', 'Ed')]), undefined, 'a file of a club');
  assert.deepEqual(namesIn([g('Ann', 'Bob'), g('ann', 'Cy')])[0], { name: 'Ann', games: 2 });
});
test('names match whatever their capitals and spaces', () => {
  assert.equal(scout([g('Magnus  Carlsen', 'Bob'), g('Bob', 'magnus carlsen ')], 'Magnus Carlsen').games, 2);
});
test('findings say what happened, not what it proves', () => {
  const s = scout(Array.from({ length: 12 }, () => g('Ann', 'Bob', '0-1')), 'Ann'), all = s.notes.join(' ');
  assert.doesNotMatch(all, /works|Struggles|matters|dangerous/);
  assert.match(all, /12 of 12 losses came before move 25/);
});
test('an unfinished game is not counted in a score', () => {
  const s = scout([g('Ann', 'Bob', '1-0'), g('Ann', 'Bob', '*')], 'Ann');
  assert.equal(s.asWhite.games, 1); assert.equal(s.unfinished, 1); assert.equal(s.games, 2);
});
