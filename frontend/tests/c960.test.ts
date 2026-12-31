import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { backRank, begin, castles, engineFen, ninePgn, playOut, step, type Nine } from '../src/core/c960.ts';

test('there are 960 different back ranks, each by the rules', () => {
  const all = new Set(Array.from({ length: 960 }, (_, n) => backRank(n)));
  assert.equal(all.size, 960); assert.equal(backRank(518), 'RNBQKBNR'); assert.equal(backRank(0), 'BBQNNRKR'); assert.equal(backRank(959), 'RKRNNQBB');
  for (const r of all) {
    assert.equal([...r].sort().join(''), 'BBKNNQRR'); assert.ok(r.indexOf('R') < r.indexOf('K') && r.indexOf('K') < r.lastIndexOf('R'));
    assert.notEqual(r.indexOf('B') % 2, r.lastIndexOf('B') % 2);
  }
});
const count = (s: Nine, d: number): number => {
  if (!d) return 1;
  let n = 0;
  for (const m of new Chess(s.fen).moves({ verbose: true })) n += count(step(s, m.lan)!.state, d - 1);
  for (const c of castles(s)) n += count(step(s, c.king + c.rook)!.state, d - 1);
  return n;
};
test('the number of positions agrees with the published counts', () => {
  assert.equal(count(begin(518), 3), 8902);
  // Position 1 of the common Chess960 perft suite, and Kiwipete, which is full of castling.
  assert.equal(count({ fen: 'bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w - - 2 9', rights: 'HFhf' }, 3), 12189);
  assert.equal(count({ fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w - - 0 1', rights: 'HAha' }, 3), 97862);
});
test('castling obeys its own conditions', () => {
  // The rook on b1 shields the king's landing square from the rook on a1.
  assert.deepEqual(castles({ fen: '4k3/8/8/8/8/8/8/rR1K4 w - - 0 1', rights: 'B' }), []);
  const s = { fen: '4k3/8/8/8/8/8/8/5RK1 w - - 0 1', rights: 'F' }, [c] = castles(s);
  assert.equal(c.to, 'c1'); assert.equal(step(s, 'g1f1')!.state.fen, '4k3/8/8/8/8/8/8/2KR4 b - - 1 1');
  assert.equal(step({ fen: '4k3/8/8/8/8/8/8/6KR w - - 0 1', rights: 'H' }, 'g1h1')!.state.fen, '4k3/8/8/8/8/8/8/5RK1 b - - 1 1');
  assert.deepEqual(castles({ fen: '4k3/8/8/8/2r5/8/8/R3K3 w - - 0 1', rights: 'A' }), []);
});
test('rights go with the king, the rook and a captured rook', () => {
  const s = { fen: 'r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1', rights: 'HAha' };
  assert.equal(step(s, 'a1a8')!.state.rights, 'Hh'); assert.equal(step(s, 'e1e2')!.state.rights, 'ha'); assert.equal(step(s, 'e1h1')!.state.rights, 'ha');
});
test('a game is replayed and written out', () => {
  const g = playOut(518, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1h1']);
  assert.equal(g.moves[6].san, 'O-O'); assert.equal(g.moves[6].to, 'g1'); assert.equal(engineFen(g.states[7]).split(' ')[2], 'ha');
  assert.match(ninePgn(518, g.moves, { Result: '*' }), /\[Variant "Chess960"\][\s\S]*4\. O-O \*/);
  assert.equal(playOut(518, ['f2f3', 'e7e5', 'g2g4', 'd8h4']).over, 'mate');
});
