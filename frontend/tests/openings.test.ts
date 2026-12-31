import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alsoGood, habits, REPERTOIRES, suited, tree, walk, yours } from '../src/core/repertoire.ts';
import { strayed } from '../src/core/strayed.ts';
import { setLang, tr } from '../src/i18n/index.ts';

test('every line is legal, ends with a move of yours or a reply, and has its Arabic', () => {
  setLang('ar');
  for (const r of REPERTOIRES) {
    assert.ok(/[\u0600-\u06ff]/.test(tr(r.name)) && /[\u0600-\u06ff]/.test(tr(r.idea)), r.name + r.idea);
    for (const l of r.lines) { assert.equal(walk(l.moves).length, l.moves.length + 1); assert.ok(yours(r.side, l.moves).length >= 5, r.id + l.name); assert.ok(/[\u0600-\u06ff]/.test(tr(l.name)), l.name); }
  }
  setLang('en');
});
test('the tree holds every line once', () => {
  for (const r of REPERTOIRES) {
    let ends = 0; const go = (b: ReturnType<typeof tree>): void => b.forEach((x) => { if (!x.next.length) ends++; go(x.next); }); go(tree(r.lines));
    assert.equal(ends, r.lines.length, r.id);
  }
});
test('a taste brings one opening for each side and first move', () => {
  assert.deepEqual(suited({ attack: 2, calm: 0, simple: 0 }).map((r) => r.id), ['vienna', 'dragon', 'kings-indian']);
  assert.deepEqual(suited({ attack: 0, calm: 0, simple: 2 }).map((r) => r.id), ['london', 'caro', 'orthodox']);
  const h = habits([{ side: 'w', moves: 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Qb3 Nd4 Bxf7+ Ke7 Qc4 b5 Qxd4 exd4 Nf3 Kxf7'.split(' ') }]);
  assert.equal(h.games, 1); assert.ok(h.sharp > 15);
});
test('a game that leaves the line by your move is found, and by theirs is not', () => {
  const it = REPERTOIRES.find((r) => r.id === 'italian')!;
  assert.deepEqual(strayed(it, 'e4 e5 Nf3 Nc6 Bc4 Bc5 Ng5'.split(' '), 'w'), { at: 6, played: 'Ng5', line: 'e4 e5 Nf3 Nc6 Bc4 Bc5'.split(' '), right: 'c3' });
  assert.equal(strayed(it, 'e4 e5 Nf3 Nc6 Bc4 h6 d4'.split(' '), 'w'), null);
  assert.equal(strayed(it, 'd4 d5'.split(' '), 'w'), null);
  assert.ok(alsoGood(it, it.lines[0].moves, 8, 'd4')); assert.ok(!alsoGood(it, it.lines[0].moves, 8, 'a3'));
});
