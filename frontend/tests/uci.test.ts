import test from 'node:test';
import assert from 'node:assert/strict';
import { Uci, type Transport } from '../src/core/uci.ts';
import { Pool } from '../src/core/pool.ts';

/** An engine that answers only when told to. */
function fake() {
  let cb: (l: string) => void = () => undefined;
  const sent: string[] = [];
  const t: Transport = { send: (l) => { sent.push(l); }, onLine: (f) => { cb = f; }, close: () => { sent.push('closed'); } };
  return { t, sent, say: (l: string) => cb(l), async ready() { cb('uciok'); await tick(); cb('readyok'); await tick(); } };
}
const tick = () => new Promise((r) => setTimeout(r, 1));
const soon = <T>(p: Promise<T>) => Promise.race([p.then(() => 'done', (e: Error) => e.name === 'AbortError' ? 'aborted' : e.message), new Promise<string>((r) => setTimeout(() => r('still waiting'), 60))]);
const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test('closing the engine ends the search that is running and the ones behind it', async () => {
  const f = fake(), u = new Uci(f.t); await f.ready();
  const a = soon(u.analyse(FEN, { nodes: 1 })), b = soon(u.analyse(FEN, { nodes: 1 })); await tick();
  u.close();
  assert.equal(await a, 'The engine is closed.');
  assert.equal(await b, 'The engine is closed.');
  assert.equal(await soon(u.analyse(FEN, { nodes: 1 })), 'The engine is closed.', 'and nothing new begins');
});
test('closing the engine while it starts leaves nothing waiting', async () => {
  const f = fake(), u = new Uci(f.t);
  const a = soon(u.analyse(FEN, { nodes: 1 })); await tick(); u.close();
  assert.equal(await a, 'The engine is closed.');
});
test('a search cancelled while the engine starts never begins', async () => {
  const f = fake(), u = new Uci(f.t), stop = new AbortController();
  const a = soon(u.analyse(FEN, { nodes: 1 }, stop.signal)); await tick(); stop.abort(); await f.ready();
  assert.equal(await a, 'aborted');
  assert.ok(!f.sent.some((l) => l.startsWith('go')), 'no search was sent');
});
test('a cancelled search says stop, and the next one gets its own answer', async () => {
  const f = fake(), u = new Uci(f.t), stop = new AbortController(); await f.ready();
  const a = soon(u.analyse(FEN, { nodes: 1 }, stop.signal)), b = u.analyse(FEN, { nodes: 1 }); await tick();
  stop.abort(); assert.equal(f.sent.at(-1), 'stop');
  f.say('bestmove e2e4'); assert.equal(await a, 'aborted'); await tick();
  f.say('bestmove d2d4'); assert.equal((await b).bestmove, 'd2d4');
});
test('a crash leaves no listener on the signal', async () => {
  const f = fake(), u = new Uci(f.t), stop = new AbortController(); await f.ready();
  const a = soon(u.analyse(FEN, { nodes: 1 }, stop.signal)); await tick(); u.crash('gone');
  assert.equal(await a, 'gone'); const n = f.sent.length; stop.abort(); assert.equal(f.sent.length, n);
});

const info = (depth: number, place: number, cp: number, move: string, bound = '') => `info depth ${depth} seldepth 9 multipv ${place} score cp ${cp}${bound} nodes 1 nps 1 time 1 pv ${move}`;
test('an answer never mixes lines of two depths', async () => {
  const f = fake(), u = new Uci(f.t); await f.ready();
  const a = u.analyse(FEN, { nodes: 1, multipv: 3 }); await tick();
  [info(9, 1, 30, 'e2e4'), info(9, 2, 20, 'd2d4'), info(9, 3, 10, 'g1f3'), info(10, 1, 55, 'd2d4'), info(10, 2, 15, 'e2e4')].forEach(f.say);
  f.say('bestmove d2d4');
  assert.deepEqual((await a).lines.map((l) => [l.depth, l.cp, l.pv[0]]), [[9, 30, 'e2e4'], [9, 20, 'd2d4'], [9, 10, 'g1f3']], 'the cut-off pass would list d4 twice or compare depths');
});
test('a score that is only a bound is not used', async () => {
  const f = fake(), u = new Uci(f.t); await f.ready();
  const a = u.analyse(FEN, { nodes: 1, multipv: 1 }); await tick();
  f.say(info(9, 1, 30, 'e2e4')); f.say(info(10, 1, 90, 'd2d4', ' lowerbound')); f.say('bestmove d2d4');
  assert.deepEqual((await a).lines.map((l) => l.cp), [30]);
});

test('closing the pool answers everyone, and no engine starts afterwards', async () => {
  let made = 0; const p = new Pool(1, () => { made++; const f = fake(), u = new Uci(f.t); void f.ready(); return u; });
  const all = [1, 2, 3].map(() => soon(p.analyse(FEN, { nodes: 1 }))); await tick();
  p.close();
  assert.deepEqual(await Promise.all(all), Array(3).fill('The engine is closed.'));
  assert.equal(await soon(p.analyse(FEN, { nodes: 1 })), 'The engine is closed.');
  assert.equal(made, 1);
});
test('a place in the queue is given up when the wait is cancelled', async () => {
  const fs: ReturnType<typeof fake>[] = []; const p = new Pool(1, () => { const f = fake(); fs.push(f); return new Uci(f.t); });
  const stop = new AbortController(), a = p.analyse(FEN, { nodes: 1 }), b = soon(p.analyse(FEN, { nodes: 1 }, stop.signal)), c = p.analyse(FEN, { nodes: 1 });
  await fs[0].ready(); stop.abort(); assert.equal(await b, 'aborted');
  fs[0].say('bestmove e2e4'); assert.equal((await a).fen, FEN); await tick(); fs[0].say('bestmove d2d4'); assert.equal((await c).fen, FEN);
});
test('an engine that dies is replaced for the next in line', async () => {
  const us: Uci[] = [], fs: ReturnType<typeof fake>[] = []; const p = new Pool(1, () => { const f = fake(), u = new Uci(f.t); fs.push(f); us.push(u); return u; });
  const a = soon(p.analyse(FEN, { nodes: 1 })), b = p.analyse(FEN, { nodes: 1 }); await fs[0].ready();
  us[0].crash('gone'); assert.equal(await a, 'gone'); await tick(); await fs[1].ready(); fs[1].say('bestmove e2e4');
  assert.equal((await b).fen, FEN); p.close();
});
