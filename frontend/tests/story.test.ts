import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { AR_STORY } from '../src/i18n/ar-story.ts';
import { choose, reached, says, stars, TOWER } from '../src/core/story.ts';

const line = (uci: string, cp: number) => ({ cp, depth: 9, pv: [uci] });
const never = () => 0.99;

test('every floor starts from a legal position that is not over', () => {
  for (const f of TOWER) { const g = new Chess(f.fen); assert.ok(!g.isGameOver(), f.id); assert.match(f.name, /^\w+$/); }
  assert.equal(new Set(TOWER.map((f) => f.id)).size, TOWER.length);
  // The crown floor takes your queen, the last floor takes the king's.
  assert.ok(!new Chess(TOWER[3].fen).fen().split(' ')[0].includes('Q'));
  const top = TOWER.at(-1)!;
  assert.equal(top.side, 'b');
  assert.ok(top.fen!.split(' ')[0].includes('q') && !top.fen!.split(' ')[0].includes('Q'));
});

test('a style bends the choice, but never far', () => {
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1';
  const lines = [line('d2d3', 40), line('e1g1', 35), line('c4f7', -20), line('f3g1', 10)];
  assert.equal(choose(fen, 'd2d3', lines, { style: 'plain', slip: 0 }, never), 'd2d3');
  assert.equal(choose(fen, 'd2d3', lines, { style: 'reckless', slip: 0 }, never), 'c4f7');
  assert.equal(choose(fen, 'd2d3', lines, { style: 'timid', slip: 0 }, never), 'e1g1');
  assert.equal(choose(fen, 'd2d3', lines, { style: 'artist', slip: 0 }, never), 'c4f7');
  lines[2].cp = -400;
  assert.equal(choose(fen, 'd2d3', lines, { style: 'reckless', slip: 0 }, never), 'd2d3');
});

test('a mate is always played, and a slip never walks into one', () => {
  const fen = new Chess().fen();
  assert.equal(choose(fen, 'e2e4', [{ mate: 2, depth: 9, pv: ['e2e4'] }, line('d2d4', 0)], { style: 'timid', slip: 1 }, never), 'e2e4');
  assert.equal(choose(fen, 'e2e4', [line('e2e4', 0), line('d2d4', 0), { mate: -1, depth: 9, pv: ['f2f3'] }], { style: 'plain', slip: 1 }, never), 'd2d4');
});

test('the opponent speaks about what just happened', () => {
  const f = TOWER[0], m = (side: 'w' | 'b', san: string, captured?: string) => ({ side, san, captured });
  assert.equal(says(f, []), f.hello);
  assert.equal(says(f, [m('w', 'e4'), m('b', 'Qxf2+', 'p')]), f.checks);
  assert.equal(says(f, [m('w', 'e4'), m('b', 'Bxc3', 'n')]), f.takes);
  assert.equal(says(f, [m('w', 'Bxc6', 'n'), m('b', 'a6')]), f.hurt);
  assert.equal(says(f, [m('w', 'e4')], 'win'), f.beaten);
});

test('stars and floors', () => {
  assert.equal(stars(true, 50), 1); assert.equal(stars(false, 79), 2); assert.equal(stars(false, 80), 3);
  assert.equal(reached({}), 0); assert.equal(reached({ dov: 1 }), 1);
  assert.equal(reached(Object.fromEntries(TOWER.map((f) => [f.id, 1]))), TOWER.length - 1);
});

test('every word of the story has its Arabic', () => {
  const have = new Set(AR_STORY.trim().split('\n').map((l) => l.split('|')[0]));
  for (const f of TOWER) for (const k of ['name', 'title', 'tale', 'rule', 'hello', 'takes', 'checks', 'hurt', 'musing', 'beaten', 'wins'] as const) assert.ok(have.has(f[k]), `${f.id}.${k}: ${f[k]}`);
});
