import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { answers, dailyIndex, dayOf, fromGames, fromStored, learned, mateIn, players, queue, raceOrder, remember, streak, type Memory, type Played, type Stored } from '../src/core/puzzles.ts';

const bank: Stored[] = JSON.parse(readFileSync(new URL('../public/data/puzzles.json', import.meta.url), 'utf8'));

test('every stored puzzle can be played to its end, and a mate ends in mate', () => {
  for (const s of bank) {
    const p = fromStored(s), g = new Chess(p.fen);
    assert.equal(p.line.length % 2, 1, 'it ends with your move');
    p.line.forEach((u, i) => {
      if (i % 2 === 0) assert.ok(answers(p, g.fen(), u, i));
      g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    });
    assert.equal(g.isCheckmate(), s.goal === 'mate', s.fen);
    if (s.goal === 'mate') assert.ok(mateIn(p) >= 1);
  }
  assert.equal(new Set(bank.map((s) => fromStored(s).id)).size, bank.length, 'no puzzle twice');
});

test('any mate is right in a mate puzzle, and nothing else is', () => {
  const p = { id: 'x', fen: '6k1/5ppp/8/8/8/8/8/RQ4K1 w - - 0 1', side: 'w' as const, line: ['a1a8'], goal: 'mate' as const };
  assert.ok(answers(p, p.fen, 'a1a8', 0));
  assert.ok(answers(p, p.fen, 'b1b8', 0));
  assert.ok(!answers(p, p.fen, 'a1a7', 0));
  assert.ok(!answers({ ...p, goal: 'win' }, p.fen, 'b1b8', 0));
});

test('the daily puzzle follows the calendar and goes round without a gap', () => {
  const eve = dayOf(new Date(2026, 11, 31, 23, 59)), day = dayOf(new Date(2027, 0, 1, 0, 1));
  assert.equal(day - eve, 1);
  assert.equal(dailyIndex(day, 100), 0);
  assert.equal(dailyIndex(eve, 100), 99);
  assert.equal(dailyIndex(day + 250, 100), 50);
});

test('a streak survives until the day is over, and breaks after a day missed', () => {
  assert.equal(streak([7, 8, 9], 9), 3);
  assert.equal(streak([7, 8, 9], 10), 3);
  assert.equal(streak([7, 8, 9], 11), 0);
  assert.equal(streak([5, 7, 8], 8), 2);
});

test('a mistake comes back after 1, 3, 7 and 21 days, and a wrong answer starts over', () => {
  let m: Memory | undefined, day = 100;
  const waits: number[] = [];
  for (let i = 0; i < 4; i++) { m = remember(m, true, day); waits.push(m.due - day); assert.ok(!learned(m)); day = m.due; }
  assert.deepEqual(waits, [1, 3, 7, 21]);
  assert.ok(learned(remember(m, true, day)));
  assert.deepEqual(remember(m, false, day), { step: 0, due: day + 1 });
  assert.equal(remember(m, true, day - 5), m, 'too early changes nothing');
});

const move = (over: object) => ({ ply: 1, side: 'w', san: 'a3', uci: 'a2a3', before: 'fen1 w - - 0 1', rating: 'blunder', loss: 30, winBefore: 60, best: { uci: 'e2e4', san: 'e4', line: ['e4'] }, ...over });
const game = (id: string, white: string, black: string, moves: object[]) => ({ id, white, black, review: { moves } }) as unknown as Played;

test('your games give your mistakes, not the other side\'s, and never the same one twice', () => {
  const games = [
    game('1', 'Ann ', 'Bob', [move({}), move({ side: 'b', before: 'fen2 b - - 0 1' }), move({ before: 'fen3 w - - 0 2', rating: 'good' }), move({ before: 'fen4 w - - 0 3', winBefore: 5 })]),
    game('2', 'Cy', 'ann', [move({ before: 'fen5 w - - 0 1' }), move({ side: 'b', before: 'fen6 b - - 0 1' })]),
    game('3', 'Ann', 'Di', [move({ before: 'fen1 w - - 9 9' })]),
    { id: '4', white: 'Zed', black: 'Zed' },
  ];
  assert.deepEqual(players(games)[0], 'Ann ');
  assert.ok(!players(games).includes('Zed'));
  const mine = fromGames(games, ['ANN']);
  assert.deepEqual(mine.map((p) => p.was!.game), ['1', '2']);
  assert.equal(mine[1].was!.against, 'Cy');
  const memory = { [mine[1].id]: { step: 1, due: 10 } };
  assert.deepEqual(queue(mine, memory, 9), [mine[0]]);
  assert.deepEqual(queue(mine, memory, 10), [mine[1], mine[0]]);
});

test('a race starts easy and uses every puzzle once', () => {
  const all = bank.map(fromStored), order = raceOrder(all, () => 0.5);
  assert.equal(new Set(order).size, all.length);
  assert.ok(order.slice(0, 5).every((p) => p.level === 1));
});
