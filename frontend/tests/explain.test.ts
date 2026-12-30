import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { idea, payoff } from '../src/core/explain.ts';
import { toMoves } from '../src/core/review.ts';

const played = (line: string) => { const g = new Chess(); for (const m of line.split(' ')) g.move(m); return toMoves(g); };
const line = (fen: string, sans: string) => { const g = new Chess(fen); return { cp: 0, depth: 10, pv: sans.split(' ').map((s) => g.move(s).lan) }; };

test('taking back is not winning a piece', () => {
  const moves = played('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3'), last = moves.at(-1)!;
  assert.equal(payoff(last.after, line(last.after, 'Qxf3 dxe5'), 'w', last.captured), '');
  const back = played('e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3');
  assert.equal(idea(back.at(-1)!, back.at(-2)), 'it takes back');
});
test('winning a piece is still said', () => {
  const last = played('e4 e5 Nf3 Bd6 Bc4 Qg5').at(-1)!;
  assert.equal(payoff(last.after, line(last.after, 'Nxg5 a6'), 'w', last.captured), 'wins the queen');
});
test('mate comes before material', () => {
  const last = played('f3 e5 g4').at(-1)!;
  assert.equal(payoff(last.after, { ...line(last.after, 'Qh4#'), mate: 1 }, 'b'), 'is mate');
});
