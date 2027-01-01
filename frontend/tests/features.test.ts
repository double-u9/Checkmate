import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FEATURES, findFeatures, PUZZLES } from '../src/core/features.ts';
import { loadLang, OFFERED, setLang, textsOf, tr } from '../src/i18n/index.ts';

const all = FEATURES.flatMap((g) => g.items), names = (text: string) => findFeatures(text, tr).map((f) => f.name);

test('every feature leads somewhere that the app knows', () => {
  const app = readFileSync(new URL('../src/views/App.tsx', import.meta.url), 'utf8');
  assert.equal(new Set(all.map((f) => f.name)).size, all.length);
  for (const f of all) {
    assert.ok(!!f.to !== !!f.set, f.name);
    if (f.to) assert.ok(app.includes(`view === '${f.to.split('/')[0]}'`), f.to);
  }
  for (const p of PUZZLES.flatMap((g) => g.items)) assert.match(p.to!, /^train\//);
});
test('every feature has its words in every language', async () => {
  for (const l of OFFERED.filter((x) => x !== 'en')) {
    await loadLang(l); setLang(l); const has = new Map(textsOf(l));
    for (const t of [...FEATURES, ...PUZZLES].flatMap((g) => [g.name, ...g.items.flatMap((f) => [f.name, f.what])])) if (!t.startsWith('English,')) assert.ok(has.has(t) || tr(t) !== t, `${l} lacks: ${t}`);
  }
  setLang('en');
});
test('the search finds a feature by other words too', () => {
  setLang('en');
  assert.ok(names('puzzle').length > 15); assert.equal(names('arabic')[0], 'Language'); assert.ok(names('PGN').includes('Review a game')); assert.ok(names('whatsapp').includes('Play a friend')); assert.deepEqual(names('   '), []); assert.deepEqual(names('zzzz'), []);
  setLang('ar');
  // With or without the hamza, and with the article or without it.
  for (const w of ['الغاز', 'لغز', 'ألغاز']) assert.ok(names(w).length > 5, w);
  assert.equal(names('نسختك')[0], 'Play your twin'); assert.ok(names('توأم').includes('Play your twin')); assert.ok(names('لغة').includes('Language')); assert.ok(names('كاميرا').includes('Follow a real game')); assert.ok(names('صديقي').includes('Play a friend'));
  setLang('en');
});
test('each word that the search suggests finds something, in every language', async () => {
  for (const l of OFFERED) {
    await loadLang(l); setLang(l);
    for (const w of tr('Puzzles, language, backup…').replace('…', '').split(/[,،]/)) assert.ok(names(w).length, `${l}: ${w}`);
  }
  setLang('en');
});
