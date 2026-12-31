import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

/** Local storage with a limit, as in a browser. */
class Store { m = new Map<string, string>(); room = Infinity;
  get length() { return this.m.size; } key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); } clear() { this.m.clear(); }
  setItem(k: string, v: string) { let n = v.length; for (const [a, b] of this.m) if (a !== k) n += b.length; if (n > this.room) throw new DOMException('full', 'QuotaExceededError'); this.m.set(k, v); } }
const store = new Store();
Object.assign(globalThis, { localStorage: store, location: { origin: 'https://x.test', pathname: '/' } });
const { fetchGames, findGame, fromPgn, gameFromCode, gameToLink, loadGames, parseText, saveGame, splitPgn } = await import('../src/lib/games.ts');
beforeEach(() => { store.clear(); store.room = Infinity; });

const A = '[White "Ann"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0';
const B = '[Site "x"]\n[White "Cy"]\n[Black "Di"]\n\n1. d4 {[%clk 0:01] a note\n[not a tag] here} d5 *';

test('games are told apart without an Event tag, whatever the order of the tags', () => {
  const p = parseText(`${A}\n\n${B}\n\n[Event "z"]\n[White "Ed"]\n\n1. c4 *`);
  assert.equal(p.kind, 'games');
  if (p.kind === 'games') { assert.deepEqual(p.games.map((g) => g.white), ['Ann', 'Cy', 'Ed']); assert.equal(p.skipped, 0); }
});
test('games without any tags are told apart by their results', () => {
  assert.equal(splitPgn('1. e4 e5 1-0\n\n1. d4 d5 1/2-1/2\n\n1. c4 *').length, 3);
});
test('a broken game in a file is counted, not hidden', () => {
  const p = parseText(`${A}\n\n[White "No"]\n\n1. e4 Kxh8 *\n\n${B}`);
  if (p.kind === 'games') { assert.equal(p.games.length, 2); assert.equal(p.skipped, 1); }
});
test('a long game with notes makes a link that opens again', () => {
  const g = fromPgn(`[White "Ann"]\n[Black "بوب"]\n[Annotator "Someone Private"]\n\n1. e4 {${'long note '.repeat(30000)}} e5 *`);
  const link = gameToLink(g), back = gameFromCode(link.split('#/g/')[1]);
  assert.equal(back.black, 'بوب'); assert.equal(back.plies, 2);
  assert.ok(link.length < 600, 'the notes stay out of the link'); assert.ok(!back.pgn.includes('Someone Private'));
});
test('a game that could not be stored still opens, and the caller is told', () => {
  store.room = 10; const g = fromPgn(A);
  assert.equal(saveGame(g), 'none'); assert.equal(findGame(g.id)?.white, 'Ann'); assert.equal(loadGames().length, 0);
});
test('when room is short, the review is dropped and the caller is told', () => {
  const g = fromPgn(A); store.room = JSON.stringify([g]).length + 60;
  assert.equal(saveGame({ ...g, review: { pad: 'x'.repeat(500) } as never }), 'plain'); assert.equal(loadGames().length, 1);
});

const answer = (v: unknown, text = false) => ({ ok: true, status: 200, json: async () => v, text: async () => (text ? v : '') });
test('chess.com: older months are read until there are enough games, and unreadable ones are counted', async () => {
  const month = (n: number) => `https://api.chess.com/pub/player/ann/games/2026/${String(n).padStart(2, '0')}`;
  Object.assign(globalThis, { fetch: async (u: string) => u.endsWith('archives') ? answer({ archives: Array.from({ length: 12 }, (_, i) => month(i + 1)) })
    : answer({ games: [{ rules: 'chess', pgn: `[White "Ann"]\n[Black "Bob"]\n[Date "2026.${u.slice(-2)}.01"]\n\n1. e4 e5 *` }, ...(u.endsWith('12') ? [{ rules: 'chess', pgn: '1. e4 Kxh8' }] : [])] }) });
  const f = await fetchGames('chess.com', 'Ann', 9);
  assert.equal(f.games.length, 9); assert.equal(f.skipped, 1); assert.equal(f.from, '2026.04.01'); assert.equal(f.to, '2026.12.01');
});
test('a site that does not answer is given up on', async () => {
  Object.assign(globalThis, { fetch: (_: string, o: { signal: AbortSignal }) => new Promise((_r, no) => o.signal.addEventListener('abort', () => no(o.signal.reason))) });
  await assert.rejects(fetchGames('lichess', 'ann', 5, undefined, 20), /did not answer in time/);
  const stop = new AbortController(); setTimeout(() => stop.abort(), 10);
  await assert.rejects(fetchGames('lichess', 'ann', 5, stop.signal), { name: 'AbortError' });
});

test('a backup brings games, settings and progress to another browser, and refuses other files', async () => {
  const { makeBackup, readBackup } = await import('../src/lib/backup.ts');
  saveGame(fromPgn(A)); store.setItem('checkmate.settings.v2', '{"lang":"ar"}'); store.setItem('other', 'x');
  store.setItem('checkmate.lichess.token', 'SECRET'); store.setItem('checkmate.online.key', 'SECRET'); store.setItem('checkmate.keep.online:seat', '"SECRET"');
  const file = makeBackup(); assert.ok(!file.includes('"other"')); assert.ok(!file.includes('SECRET'), 'a sign-in never leaves this browser');
  store.clear(); saveGame(fromPgn(B));
  assert.equal(readBackup(file), 2); assert.equal(store.getItem('checkmate.settings.v2'), '{"lang":"ar"}');
  assert.throws(() => readBackup('{"a":1}'), /not a Checkmate backup/); assert.throws(() => readBackup('hello'), /not a Checkmate backup/);
  assert.equal(loadGames().length, 2);
});
