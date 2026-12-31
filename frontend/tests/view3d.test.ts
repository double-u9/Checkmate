import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ground, project, TALL, under } from '../src/core/view3d.ts';
import { ears, mesh } from '../src/ui/meshes.ts';
test('a point of the board goes to the picture and back, and everything fits in it', () => {
  for (const u of [-0.5, -0.2, 0, 0.44, 0.5]) for (const v of [-0.5, -0.1, 0.3, 0.5]) {
    const p = project(u, v), g = ground(p.x, p.y); assert.ok(Math.abs(g.u - u) < 1e-9 && Math.abs(g.v - v) < 1e-9);
    const top = project(u * 0.875, v * 0.875, TALL.k * 0.125); assert.ok([p.x, p.y, top.x, top.y].every((x) => Math.abs(x) <= 0.5), JSON.stringify([p, top]));
  }
});
test('a tap on the head of a tall piece finds that piece', () => {
  const men = [{ u: 0.0625, v: 0.4375, code: 'K' }, { u: 0.0625, v: 0.1875, code: 'P' }], head = project(0.0625, 0.4375, 0.16);
  assert.equal(under(head.x, head.y, men), 0); assert.equal(under(0.4, 0.4, men), -1);
});
test('every piece is a closed solid with outward faces', () => {
  for (const k of 'pnbrqk') {
    const m = mesh(k); assert.ok(m.length % 21 === 0 && m.every(Number.isFinite));
    let vol = 0, top = 0;
    for (let i = 0; i < m.length; i += 21) { const [a, b, c] = [0, 7, 14].map((o) => [m[i + o], m[i + o + 1], m[i + o + 2]]); vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; top = Math.max(top, a[1], b[1], c[1]); }
    assert.ok(vol > 0.05 && vol < 0.3, `${k} ${vol}`); assert.ok(Math.abs(top - TALL[k]) < 0.02, `${k} ${top}`);
  }
  assert.equal(ears([[0, 0], [2, 0], [2, 2], [1, 0.5], [0, 2]]).length, 3);
});
