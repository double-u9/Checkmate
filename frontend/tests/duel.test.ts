import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Duel, type Snap } from '../src/lib/online/duel.ts';

function pair(base = 60, inc = 0) {
  let t = 1_000_000;
  const net = { up: true, now: () => t, pass: (ms: number) => { for (let i = 0; i < ms; i += 500) { t += 500; a.tick(); b.tick(); flush(); } } };
  const box: [Duel, Snap][] = [];
  const terms = { base, inc, first: 'w' as const };
  const a: Duel = new Duel({ terms, seat: 'w', name: 'A', now: net.now, out: (s) => { if (net.up) box.push([b, JSON.parse(JSON.stringify(s))]); } });
  const b: Duel = new Duel({ terms, seat: 'b', name: 'B', now: net.now, out: (s) => { if (net.up) box.push([a, JSON.parse(JSON.stringify(s))]); } });
  function flush() { for (let i = 0; box.length && i < 99; i++) { const [d, s] = box.shift()!; d.take(s); } }
  const go = (...m: string[]) => { for (const u of m) { t += 1000; assert.ok((a.me === a.turn ? a : b).move(u), u); flush(); } };
  return { a, b, net, go, flush };
}

test('a whole game to mate, then a rematch with the colours swapped', () => {
  const { a, b, go, flush } = pair();
  go('f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.deepEqual(a.s.over, { won: 'b', by: 'mate' }); assert.deepEqual(b.s.over, a.s.over);
  a.rematch(); flush(); assert.equal(b.s.theirAgain, true); b.rematch(); flush();
  assert.equal(a.s.g, 2); assert.equal(b.s.g, 2); assert.equal(a.me, 'b'); assert.equal(b.me, 'w');
  go('e2e4', 'e7e5'); assert.deepEqual(a.s.line, b.s.line);
});
test('illegal, out of turn and rewritten moves are refused by both sides', () => {
  const { a, b, go } = pair(); go('e2e4');
  assert.equal(b.move('e7e4'), false); assert.equal(a.move('d2d4'), false);
  a.take({ g: 1, m: 'e2e4 e7e2', c: [60000, 60000], n: 'x' }); assert.equal(a.s.line.length, 1); assert.equal(a.s.fault, 'refused');
  a.take({ g: 1, m: 'd2d4 e7e5', c: [60000, 60000], n: 'x' }); assert.deepEqual(a.s.line, ['e2e4']);
  b.take({ g: 1, m: 'e2e4 e7e5 d2d4', c: [60000, 60000], n: 'x' }); assert.equal(b.s.line.length, 1);
});
test('a dropped connection heals itself, clocks included', () => {
  const { a, b, net, go } = pair(60, 2); go('e2e4', 'e7e5');
  net.up = false; assert.ok(a.move('g1f3')); net.pass(12_000);
  assert.equal(b.s.line.length, 2); net.up = true; net.pass(5_000);
  assert.deepEqual(b.s.line, a.s.line); go('b8c6'); assert.deepEqual(a.s.line, b.s.line); assert.deepEqual(a.s.clock, b.s.clock);
});
test('time runs out for the side to move, and false claims do not count', () => {
  const { a, b, net, go } = pair(10); go('e2e4', 'e7e5');
  a.take({ g: 1, m: 'e2e4 e7e5', c: [0, 9000], n: 'x', r: { won: 'b', by: 'time' } }); assert.equal(a.s.over, null);
  a.take({ g: 1, m: 'e2e4 e7e5', c: [9000, 9000], n: 'x', r: { won: 'b', by: 'mate' } }); assert.equal(a.s.over, null);
  a.take({ g: 1, m: 'e2e4 e7e5', c: [9000, 9000], n: 'x', r: { won: null, by: 'agreed' } }); assert.equal(a.s.over, null);
  net.pass(12_000); assert.deepEqual(a.s.over, { won: 'b', by: 'time' }); assert.deepEqual(b.s.over, a.s.over);
});
test('draw offers, declines and resigning', () => {
  const { a, b, go, flush } = pair(); go('e2e4', 'e7e5');
  a.offer(); flush(); assert.equal(b.offered, 'theirs'); b.decline(); flush(); assert.equal(a.offered, null); assert.equal(b.offered, null);
  go('g1f3'); b.offer(); flush(); assert.equal(a.offered, 'theirs'); a.offer(); flush();
  assert.deepEqual(a.s.over, { won: null, by: 'agreed' }); assert.deepEqual(b.s.over, a.s.over);
  const two = pair(); two.go('e2e4', 'e7e5'); two.b.resign(); two.flush(); assert.deepEqual(two.a.s.over, { won: 'w', by: 'resign' });
});
test('a player who leaves can be claimed against only after a while', () => {
  const { a, b, net, go } = pair(600); go('e2e4', 'e7e5'); a.claim(); assert.equal(a.s.over, null);
  net.up = false; net.pass(50_000); b.claim(); assert.deepEqual(b.s.over, { won: 'b', by: 'left' });
  net.up = true; b.send(); net.pass(5_000); assert.deepEqual(a.s.over, b.s.over);
});

test('one move a day: a whole day for each move, and only the waiting side may claim', () => {
  let now = 1_000_000; const clock = () => now; const box: Record<string, Snap[]> = { a: [], b: [] };
  const terms = { base: 86_400, inc: 0, first: 'w' as const, daily: true };
  const a = new Duel({ terms, seat: 'w', name: 'a', now: clock, out: (s) => box.a.push(s) }), b = new Duel({ terms, seat: 'b', name: 'b', now: clock, out: (s) => box.b.push(s) });
  assert.ok(a.move('e2e4')); now += 5 * 86_400_000; b.take(box.a.at(-1)!);
  assert.ok(b.move('e7e5')); now += 20 * 3_600_000; a.take(box.b.at(-1)!);
  assert.equal(Math.round(a.left('w') / 3_600_000), 4);
  a.claim(); b.claim(); assert.equal(a.s.over, null); assert.equal(b.s.over, null);
  assert.ok(a.move('g1f3')); b.take(box.a.at(-1)!); assert.equal(Math.round(b.left('b') / 3_600_000), 24);
  now += 25 * 3_600_000; b.claim(); assert.equal(b.s.over, null);
  a.claim(); assert.deepEqual(a.s.over, { won: 'w', by: 'time' });
  b.take(box.a.at(-1)!); assert.deepEqual(b.s.over, { won: 'w', by: 'time' });
});
