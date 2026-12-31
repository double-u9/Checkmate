import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUP, Pairs, roundDone, standings, type CupResults, type PairSnap } from '../src/lib/online/pairs.ts';

function room() {
  const net = { now: 1_000_000, off: new Set<number>(), box: [] as [number, PairSnap][] };
  const p = [0, 1, 2, 3].map((me) => new Pairs({ me, base: 300, inc: 2, now: () => net.now, out: (s) => net.box.push([me, JSON.parse(JSON.stringify(s))]) }));
  const flow = () => { for (let i = 0; i < 200 && net.box.length; i++) { const [from, s] = net.box.shift()!; if (!net.off.has(from)) p.forEach((x, k) => k !== from && !net.off.has(k) && x.take(from, s)); } };
  const wait = (ms: number) => { for (let t = 0; t < ms; t += 1000) { net.now += 1000; p.forEach((x, k) => !net.off.has(k) && x.tick()); flow(); } };
  const mv = (k: number, u: string) => { const ok = p[k].move(u); flow(); return ok; };
  const same = () => p.forEach((x) => assert.deepEqual([x.s.line, x.s.over, x.s.g], [p[0].s.line, p[0].s.over, p[0].s.g]));
  return { net, p, flow, wait, mv, same };
}

test('four take turns, nobody may move for another, and mate ends it for all', () => {
  const r = room();
  assert.equal(r.mv(1, 'e7e5'), false); assert.equal(r.mv(2, 'e2e4'), false);
  assert.ok(r.mv(0, 'f2f3')); assert.equal(r.mv(3, 'e7e5'), false); assert.ok(r.mv(1, 'e7e5'));
  assert.equal(r.mv(0, 'g2g4'), false); assert.ok(r.mv(2, 'g2g4')); assert.ok(r.mv(3, 'd8h4'));
  r.same(); assert.deepEqual(r.p[2].s.over, { won: 'b', by: 'mate' });
  for (const x of r.p) { x.rematch(); r.flow(); }
  r.same(); assert.equal(r.p[0].s.g, 2); assert.equal(r.p[0].mine, 'b'); assert.equal(r.p[1].mine, 'w');
  assert.equal(r.mv(0, 'e7e5'), false); assert.ok(r.mv(r.p[0].next, 'e2e4')); r.same();
});
test('a forged move is refused, two that agree repair what was missed', () => {
  const r = room(); r.mv(0, 'e2e4');
  r.p[0].take(3, { g: 1, m: 'e2e4 a7a6', c: [300_000, 300_000] }); assert.equal(r.p[0].s.line.length, 1);
  r.p[0].take(1, { g: 1, m: 'e2e4 e7e4', c: [300_000, 300_000] }); assert.equal(r.p[0].s.line.length, 1); assert.equal(r.p[0].fault, 'refused');
  r.net.off.add(3); r.mv(1, 'e7e5'); r.mv(2, 'g1f3'); r.net.off.delete(3); r.wait(9_000); r.same(); assert.equal(r.p[3].s.line.length, 3);
  r.mv(3, 'b8c6'); r.net.off.add(2); r.mv(0, 'f1c4'); r.mv(1, 'g8f6'); r.net.off.add(1); r.net.off.delete(2); r.wait(9_000);
  assert.equal(r.p[2].s.line.length, 6);
});
test('a partner plays on for someone who is gone, and they take over again', () => {
  const r = room(); r.mv(0, 'e2e4'); r.mv(1, 'e7e5'); r.net.off.add(2);
  assert.equal(r.p[0].move('g1f3'), false); r.wait(50_000); assert.ok(r.mv(0, 'g1f3')); assert.equal(r.p[1].s.line.length, 3); assert.equal(r.p[3].s.line.length, 3);
  r.net.off.delete(2); r.wait(8_000); r.same();
  assert.ok(r.mv(3, 'b8c6')); assert.ok(r.mv(0, 'f1c4')); assert.ok(r.mv(1, 'g8f6')); assert.equal(r.mv(0, 'd2d3'), false); assert.ok(r.mv(2, 'd2d3')); r.same();
});
test('resign, draw, time and a side that left', () => {
  let r = room(); r.mv(0, 'e2e4'); r.p[3].resign(); r.flow(); r.same(); assert.deepEqual(r.p[0].s.over, { won: 'w', by: 'resign' });
  r = room(); for (const [i, u] of ['e2e4', 'e7e5', 'g1f3', 'b8c6'].entries()) r.mv(i, u);
  r.p[0].offer(); r.flow(); assert.equal(r.p[1].offered, 'theirs'); assert.equal(r.p[2].offered, 'mine'); r.p[2].offer(); r.flow(); assert.equal(r.p[0].s.over, null);
  r.p[3].offer(); r.flow(); r.same(); assert.deepEqual(r.p[1].s.over, { won: null, by: 'agreed' });
  r = room(); for (const [i, u] of ['e2e4', 'e7e5', 'g1f3', 'b8c6'].entries()) r.mv(i, u);
  r.wait(306_000); r.same(); assert.deepEqual(r.p[0].s.over, { won: 'b', by: 'time' });
  r = room(); r.mv(0, 'e2e4'); r.mv(1, 'e7e5'); r.net.off.add(1); r.net.off.add(3); r.wait(50_000); r.p[2].claim(); r.flow(); assert.deepEqual(r.p[0].s.over, { won: 'w', by: 'left' });
});
test('cup: everyone meets everyone, and the table is ordered fairly', () => {
  assert.equal(new Set(CUP.map((g) => [...g].sort().join())).size, 6);
  for (const r of [0, 1, 2]) assert.equal(new Set([...CUP[r * 2], ...CUP[r * 2 + 1]]).size, 4);
  const res: CupResults = { 0: 'w', 1: 'd', 2: 'w', 3: 'b', 4: 'w', 5: 'b' }, t = standings(res);
  assert.deepEqual(t.map((x) => [x.chair, x.points, x.place]), [[0, 3, 1], [3, 1.5, 2], [1, 1, 3], [2, 0.5, 4]]);
  assert.ok(roundDone(res, 2)); assert.ok(!roundDone({ 0: 'w' }, 0));
  const even = standings({ 0: 'd', 1: 'd', 2: 'd', 3: 'd', 4: 'd', 5: 'd' }); assert.ok(even.every((x) => x.place === 1));
});
