import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import { heard, type Can } from '../src/core/heard.ts';
import { MASTERS, masterPgn } from '../src/core/masters.ts';
import { calendarFile, firstTime, googleLink } from '../src/core/remind.ts';
import { TERMS } from '../src/core/terms.ts';
import { alike } from '../src/lib/alike.ts';

test('every master game can be played through, and ends the way it did', () => {
  assert.equal(new Set(MASTERS.map((m) => m.id)).size, MASTERS.length);
  for (const m of MASTERS) { const g = new Chess(); g.loadPgn(masterPgn(m)); assert.equal(g.history().length, m.moves.split(' ').length, m.id); if (m.moves.endsWith('#')) assert.ok(g.isCheckmate(), m.id); }
});
test('the nearest master game is found, also after a change of order', () => {
  const play = (s: string) => { const g = new Chess(); return s.split(' ').map((x) => g.move(x)); };
  const a = alike(play('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Nf3'))!; assert.equal(a.m.id, 'machine'); assert.equal(a.plies, 8); assert.equal(a.next!.san, 'Ng5');
  const b = alike(play('d4 c6 e4 d5 Nc3 dxe4 Nxe4 Bf5'))!; assert.ok(['reti', 'machine'].includes(b.m.id)); assert.equal(b.plies, 7);
  assert.equal(alike(play('a4 a5')), null);
  assert.notEqual(alike(play(MASTERS.find((m) => m.id === 'opera')!.moves), 'x')?.m.id, 'opera');
});
test('every term is shown by moves that are allowed', () => {
  const by = Object.fromEntries(TERMS.flatMap((g) => g.terms).map((t) => { const c = new Chess(t.fen); t.moves.split(' ').forEach((s) => { const m = c.move(s); assert.equal(m.san, s, `${t.id}: ${s}`); }); return [t.id, c]; }));
  assert.ok(Object.values(by).length >= 26);
  assert.ok(by.stalemate.isStalemate());
  for (const k of ['checkmate', 'sacrifice', 'back-rank', 'smothered', 'scholar', 'fool']) assert.ok(by[k].isCheckmate(), k);
  // The pinned knight has no move, and in double check only the king has one.
  assert.equal(by.pin.moves({ square: 'd7' }).length, 0);
  const d = new Chess(TERMS[1].terms.find((t) => t.id === 'double-check')!.fen); d.move('Nf6+'); assert.ok(d.moves().every((s) => s.startsWith('K')));
});
test('a spoken move is understood in both languages', () => {
  const can = (fen?: string) => new Chess(fen).moves({ verbose: true }) as Can[];
  const start = can(), yes = (list: Can[], said: string, san: string) => assert.deepEqual(heard(said, list), [san], said);
  yes(start, 'knight f3', 'Nf3'); yes(start, 'Night F 3', 'Nf3'); yes(start, 'e4', 'e4'); yes(start, 'e four', 'e4'); yes(start, 'pawn to e4', 'e4'); yes(start, 'e2 e4', 'e4'); yes(start, 'knight to see three', 'Nc3');
  yes(start, 'حصان f3', 'Nf3'); yes(start, 'الحصان إف ثلاثة', 'Nf3'); yes(start, 'حصان إلى سي ٣', 'Nc3'); yes(start, 'إي أربعة', 'e4'); yes(start, 'بيدق دي أربعة', 'd4'); yes(start, 'بي ثلاثة', 'b3'); yes(start, 'إيه أربعة', 'a4');
  assert.deepEqual(heard('hello there', start), []); assert.deepEqual(heard('knight e5', start), []);
  const castle = can('r3k2r/pppq1ppp/8/8/8/8/PPPQ1PPP/R3K2R w KQkq - 0 1');
  yes(castle, 'castle', 'O-O'); yes(castle, 'castle long', 'O-O-O'); yes(castle, 'تبييت طويل', 'O-O-O'); yes(castle, 'تبييت', 'O-O'); yes(castle, 'queen takes d7', 'Qxd7+'); yes(castle, 'الوزير يأخذ الوزير', 'Qxd7+');
  const up = can('8/P5k1/8/8/8/8/6K1/8 w - - 0 1'); yes(up, 'a8', 'a8=Q'); yes(up, 'a8 knight', 'a8=N'); yes(up, 'إيه ثمانية حصان', 'a8=N');
  const two = can('4k3/8/8/8/8/8/3N3N/4K3 w - - 0 1'); assert.deepEqual(heard('knight f3', two).sort(), ['Ndf3', 'Nhf3']); yes(two, 'knight d2 f3', 'Ndf3'); yes(two, 'knight h f3', 'Nhf3');
});
test('the daily reminder starts at the next such time and repeats', () => {
  const now = new Date(2027, 0, 5, 20, 30), first = firstTime('19:00', now);
  assert.equal(first.getDate(), 6); assert.equal(firstTime('21:00', now).getDate(), 5);
  const f = calendarFile('Puzzle, today', 'https://x.test/#/train/daily', first, now);
  assert.match(f, /DTSTART:20270106T190000\r\n/); assert.match(f, /RRULE:FREQ=DAILY/); assert.match(f, /SUMMARY:Puzzle\\, today/); assert.match(f, /BEGIN:VALARM/);
  const u = new URL(googleLink('Puzzle', 'https://x.test/#/train/daily', first)); assert.equal(u.searchParams.get('dates'), '20270106T190000/20270106T190500'); assert.equal(u.searchParams.get('recur'), 'RRULE:FREQ=DAILY');
});
