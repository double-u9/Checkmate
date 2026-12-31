import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chess } from 'chess.js';
import { heard } from '../src/core/heard.ts';
import { sayable } from '../src/core/spoken.ts';
import { OFFERED, langNow, loadLang, setLang, shapesOf, textsOf, tr, type Lang } from '../src/i18n/index.ts';

const NEW = OFFERED.filter((l) => l !== 'en' && l !== 'ar') as Lang[], RATINGS = ['Brilliant', 'Great', 'Best', 'Excellent', 'Good', 'Book', 'Forced', 'Tricky', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder'];
await Promise.all(NEW.map(loadLang));
const naked = (s: string) => s.replace(/[\u2066-\u2069]/g, '');

for (const l of NEW) {
  test(`${l}: nothing is left out`, () => {
    const has = new Map(textsOf(l)), holes = (s: string) => (s.match(/#/g) ?? []).length;
    for (const [en] of textsOf('ar')) {
      const said = has.get(en); assert.ok(said, `${l} lacks: ${en}`); assert.equal(holes(said), holes(en), en);
      const names = (s: string) => RATINGS.filter((r) => new RegExp(`\\b${r}\\b`).test(s)); if (/[.:]|a (Brilliant|Miss|Blunder)/.test(en)) for (const r of names(said)) assert.ok(names(en).includes(r) || en.toLowerCase().includes(r.toLowerCase()), en);
    }
    for (const r of RATINGS) if (has.has(r)) assert.equal(naked(has.get(r)!), r);
    assert.equal(shapesOf(l).length, shapesOf('ar').length);
    shapesOf(l).forEach(([find, put], i) => { assert.equal(String(find), String(shapesOf('ar')[i][0])); const n = new RegExp(`${find.source}|`).exec('')!.length - 1; for (const m of put.matchAll(/[$@](\d)/g)) assert.ok(+m[1] <= n, put); });
  });
  test(`${l}: explains a move in whole sentences`, () => {
    setLang(l); assert.equal(langNow(), l);
    for (const s of ['Checkmate.', 'The only legal move, and it is checkmate.', 'Anything else leads to a losing position.', 'White gives up the queen on d8, and it works. If Kxd8, then Bg5+ forces mate in 3.', 'If Kxd8, then Bg5+ keeps a winning position.', 'The only move that keeps the better position: it forks the king and rook.',
      'The strongest move: it pins the knight on f6 to the queen.', 'A solid move: it develops the bishop.', 'Nf3 was stronger: it takes the pawn.', 'The natural Nxe4 runs into Qe2, which wins a piece.', 'Black has Qh4+, which is mate.', 'After Nf3 Black is left with a level game.', "This gives up part of White's position. The best move, or almost.",
      'Opening theory: Sicilian Defense.', 'It threatens Qxf7#.', 'The strongest move: the pawn becomes a queen.', 'Scores 45% as White and 52% as Black. That is over 12 and 9 games.', 'Answers 1. e4 with c5 in 5 of 8 games.', 'Scores least in the Sicilian Defense: 1 wins in 6 games.', '14 games, 32 moves on average.'].map((x) => x.replace(' The best move, or almost.', ''))) {
      const said = tr(s); assert.notEqual(said, s, s); assert.doesNotMatch(said, /\{|undefined/, s);
    }
    setLang('en');
  });
}
test('a move is understood when it is said in another language', () => {
  const can = new Chess().moves({ verbose: true }), one = (l: string, said: string, san: string) => assert.deepEqual(heard(said, can, l), [san], said);
  one('tr', 'at f3', 'Nf3'); one('tr', 'piyon e dört', 'e4'); one('fa', 'اسب f3', 'Nf3'); one('fa', 'سرباز e4', 'e4'); one('ckb', 'ئەسپ f3', 'Nf3'); one('ckb', 'سەرباز e4', 'e4');
  const rok = new Chess('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1').moves({ verbose: true }); assert.deepEqual(heard('kısa rok', rok, 'tr'), ['O-O']); assert.deepEqual(heard('uzun rok', rok, 'tr'), ['O-O-O']);
  assert.equal(sayable('Nxf6+', 'tr'), 'at alır f 6, şah');
});
