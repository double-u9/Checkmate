import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { seen } from '../src/core/fog.ts';
import { makeTwin, twinMove } from '../src/core/twin.ts';

const line = (uci: string, cp: number) => ({ cp, pv: [uci], depth: 10 }) as never;
const START = new Chess().fen();
test('the twin repeats your own moves, and slips as often as you do elsewhere', () => {
  const g = { moves: 'f4 e5 fxe5 d6 exd6 Bxd6 Nf3 g5 g3 g4'.split(' '), side: 'w' as const, against: 'Ann', fromStart: true };
  const t = makeTwin([g, g, { ...g, moves: ['e4'] }], [90, 60, 60]);
  assert.equal(t.games, 2);
  assert.deepEqual(twinMove(START, 'e2e4', [line('e2e4', 30)], t, () => 0.5), { uci: 'f2f4', from: 'Ann' });
  const c = new Chess(); c.move('f4'); c.move('d5');
  const lines = [line('g1f3', 0), line('g2g3', -30), line('b1a3', -400)];
  const count = (tw: ReturnType<typeof makeTwin>) => { let s = 7, bad = 0; for (let i = 0; i < 2000; i++) { s = (s * 16807) % 2147483647; const u = twinMove(c.fen(), 'g1f3', lines, tw, () => s / 2147483647).uci; if (u === 'b1a3') bad++; assert.ok(u); } return bad; };
  const strong = count(makeTwin([g], [95, 95, 95])), weak = count(makeTwin([g], [55, 55, 55]));
  assert.ok(strong < 10 && weak > strong + 60, `${strong} ${weak}`);
});
test('fog shows your reach, a checker, and nothing else', () => {
  const s = seen(START, 'w');
  assert.ok(s.has('e1') && s.has('e4') && s.has('f3') && !s.has('e5') && !s.has('e8')); assert.equal(s.size, 32);
  assert.ok(seen('4k3/8/8/8/7q/8/8/4K3 w - - 0 1', 'w').has('h4')); // the queen checks along the diagonal
  assert.ok(!seen('4k3/8/8/7q/8/8/8/4K3 w - - 0 1', 'w').has('h5'));
  assert.ok(seen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'w').has('d5'));
  // Every legal move ends on a square that you see.
  const g = new Chess(); let r = 3;
  for (let i = 0; i < 120 && !g.isGameOver(); i++) { const v = seen(g.fen(), g.turn()); g.moves({ verbose: true }).forEach((m) => assert.ok(v.has(m.to) || m.san.startsWith('O-O'), g.fen() + m.san)); const l = g.moves(); r = (r * 48271) % 2147483647; g.move(l[r % l.length]); }
});
