import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/core/classics.ts';
import { bossOf, brilliants, convertTask, ENDINGS, FAMOUS, famousTask, guessPoints, hardness, holdTask, knightMoves, knightPath, knightTask, nextAsked, nextRating, nextSquare, onlies, weekOf, type DrillData } from '../src/core/drills.ts';
import { fromStored, type Stored } from '../src/core/puzzles.ts';
import { winOf } from '../src/core/winprob.ts';
import { nodeEngine } from './engine-node.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const data: DrillData = read('drills.json'), bank = (read('puzzles.json') as Stored[]).map(fromStored);
const seeded = (n = 5) => () => { n = (n * 16807) % 2147483647; return n / 2147483647; };

test('knight paths are the shortest there are', () => {
  assert.equal(knightMoves('a1').length, 2); assert.equal(knightMoves('d4').length, 8);
  assert.equal(knightPath('a1', 'h8')!.length - 1, 6);
  assert.equal(knightPath('a1', 'b2')!.length - 1, 4);
  assert.equal(knightPath('a1', 'd4', ['b3', 'c2']), null, 'both ways out are shut');
  const random = seeded();
  for (let i = 0; i < 40; i++) { const t = knightTask(i % 12, random), p = knightPath(t.from, t.to, t.shut)!; assert.equal(p.length - 1, t.least); assert.ok(!p.some((s) => t.shut.includes(s))); }
});
test('a square is never asked twice in a row', () => { const random = seeded(); let s = ''; for (let i = 0; i < 300; i++) { const n = nextSquare(s, random); assert.notEqual(n, s); assert.match(n, /^[a-h][1-8]$/); s = n; } });
test('a guess is worth more the closer it is, and a pawn matters less in a won game', () => {
  assert.equal(guessPoints(1, 1), 100);
  assert.ok(guessPoints(0, 1) < guessPoints(7, 8)); assert.equal(guessPoints(-8, 8), 0);
});
test('every position of the drills can be played, by the side it says', () => {
  for (const p of [...brilliants(data), ...onlies(data)]) new Chess(p.fen).move({ from: p.line[0].slice(0, 2), to: p.line[0].slice(2, 4), promotion: p.line[0][4] });
  for (const t of [...ENDINGS, ...FAMOUS.map((f) => famousTask(f, (id) => CLASSICS.find((c) => c.id === id)!.pgn)), ...data.convert.map(convertTask as (f: string) => ReturnType<typeof convertTask>), ...data.hold.map(holdTask as (f: string) => ReturnType<typeof holdTask>)]) assert.ok(new Chess(t.fen).moves().length > 0, t.name);
  assert.equal(new Set([...data.only.map((x) => x.fen), ...data.convert, ...data.hold]).size, data.only.length + data.convert.length + data.hold.length, 'no position twice');
});
test('the engine agrees that each ending and famous position can be won or held', { timeout: 120_000 }, async () => {
  const run = async (tasks: ReturnType<typeof convertTask>[]) => {
    const e = nodeEngine();
    try { for (const t of tasks) {
      const { lines: [a] } = await e.analyse(t.fen, { nodes: 300_000, multipv: 1 }), win = new Chess(t.fen).turn() === t.side ? winOf(a) : 100 - winOf(a);
      if (t.hold) assert.ok(win > 35 && win < 65, `${t.id} should be a draw, ${win}`); else assert.ok(win > 62, `${t.id} should be won, ${win}`);
    } } finally { e.close(); }
  };
  const all = [...ENDINGS, ...FAMOUS.map((f) => famousTask(f, (id) => CLASSICS.find((c) => c.id === id)!.pgn))];
  await Promise.all([0, 1, 2, 3].map((k) => run(all.filter((_, i) => i % 4 === k))));
});
test('weeks change on Monday, and each has one boss', () => {
  const monday = Math.round(Date.UTC(2027, 0, 4) / 864e5);
  assert.equal(weekOf(monday) - weekOf(monday - 1), 1); assert.equal(weekOf(monday), weekOf(monday + 6));
  const b = bossOf(weekOf(monday), data.convert); assert.equal(b.skill, 20); assert.equal(new Chess(b.fen).turn(), b.side);
});
test('the placement test finds the level of players who answer by their strength', () => {
  const run = (real: number, seed: number) => {
    const random = seeded(seed), used: string[] = []; let now = 1100;
    for (let i = 0; i < 10; i++) { const p = nextAsked(bank, used, now, random), h = hardness({ level: p.level!, line: p.line }); used.push(p.id); now = nextRating(now, h, random() < 1 / (1 + 10 ** ((h - real) / 400)), i); }
    assert.equal(new Set(used).size, 10); return now;
  };
  const mean = (real: number) => Array.from({ length: 60 }, (_, i) => run(real, i * 31 + 3)).reduce((a, b) => a + b, 0) / 60;
  const [low, mid, high] = [mean(700), mean(1200), mean(1700)];
  assert.ok(low < mid && mid < high && Math.abs(mid - 1200) < 200, `${low} ${mid} ${high}`);
});
