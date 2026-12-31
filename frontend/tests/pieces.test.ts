import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownMarkup, setPieceArt, pieceMarkup, pieceSvg } from '../src/ui/art.ts';
const set = { wf: '#ffffff', wl: '#000000', bf: '#111111', bl: '#eeeeee', drawn: { k: { body: ['M1 1L2 2L3 3z'], line: [], base: true } }, pictures: { q: 'data:image/png;base64,AAAA' } };
test('a set of your own replaces ours everywhere, and leaves when it is off', () => {
  const ours = pieceMarkup('K');
  setPieceArt(set);
  assert.ok(pieceMarkup('K').includes('M1 1L2 2L3 3z') && pieceMarkup('k').includes('#111111') && pieceSvg('q').includes('<image') && !pieceMarkup('Q').includes('<image'));
  assert.ok(ownMarkup(set, 'n').includes('#eeeeee')); setPieceArt(null); assert.equal(pieceMarkup('K'), ours);
});
