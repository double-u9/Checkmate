import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, begin, COURSE, LESSONS, loose, TEACHERS, way } from '../src/core/lessons.ts';
import { setLang, tr } from '../src/i18n/index.ts';

test('every step of every lesson can be done, and one-move steps in one move', () => {
  for (const l of LESSONS) l.steps.forEach((s, i) => {
    const w = way(s, begin(s)); assert.ok(w?.length, `${l.id} ${i}`);
    let at = begin(s), done = false;
    for (const m of w) { const a = answer(s, at, m); assert.ok(a && !a.no, `${l.id} ${i} ${m} ${a?.no}`); at = a.next; done = a.done; }
    assert.ok(done, `${l.id} ${i} ends`);
    if (!['stars', 'take', 'promote', 'hunt'].includes(s.goal)) {
      assert.equal(w.length, 1, `${l.id} ${i}`);
      const right = loose(s.fen).moves({ verbose: true }).filter((m) => answer(s, begin(s), m.lan)?.done).map((m) => m.san);
      if (s.ok) assert.equal(right.length, s.ok.length, `${l.id} ${i} ${right}`);
      if (process.env.SHOW) console.log(l.id, i, right.join(' '));
    } else if (process.env.SHOW) console.log(l.id, i, w.join(' '));
  });
});
test('a mistake is told and taken back', () => {
  const st = LESSONS.find((l) => l.id === 'stalemate')!.steps[0], a = answer(st, begin(st), 'g1g3')!;
  assert.ok(a.no && a.next.fen === st.fen);
  const sq = LESSONS.find((l) => l.id === 'safe')!.steps[2]; assert.match(answer(sq, begin(sq), 'a1g1')!.no!, /guarded/);
});
test('the lessons speak Arabic', () => {
  setLang('ar', 'written');
  const all = [...COURSE.map((c) => c.name), ...Object.values(TEACHERS), ...LESSONS.flatMap((l) => [l.name, l.about, ...l.steps.flatMap((s) => [s.say, ...(s.well ? [s.well] : [])])])];
  assert.deepEqual(all.filter((x) => tr(x) === x), []);
  setLang('en', 'written');
});
