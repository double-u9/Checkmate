/** Makes public/data/drills.json from games the engine plays against itself. Nothing comes from another site.
 *  brilliant: positions whose best move the review itself rates Brilliant.
 *  only:      one move holds and every other move loses, checked again with a search 25 times longer.
 *  convert:   clearly better, and still to be won.
 *  hold:      clearly worse, and still to be saved.
 *
 *  node scripts/build-drills.mjs [brilliant] [only] [convert] [hold] [first random number] */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { pool } from '../tests/engine-node.ts';
import { reviewGame, toMoves } from '../src/core/review.ts';
import { findSacrifice } from '../src/core/classify.ts';
import { winOf } from '../src/core/winprob.ts';

const at = (f) => new URL(`../public/data/${f}`, import.meta.url), FILE = at('drills.json');
const [B, O, C, H] = [40, 60, 24, 24].map((d, i) => Number(process.argv[2 + i] ?? d)), WANT = { brilliant: B, only: O, convert: C, hold: H };
let seed = Number(process.argv[6] ?? 77);
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const e = pool(4), out = { brilliant: [], only: [], convert: [], hold: [], ...(existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}) };
const save = () => writeFileSync(FILE, `{\n${Object.entries(out).map(([k, v]) => `"${k}": [\n${v.map((x) => JSON.stringify(x)).join(',\n')}\n]`).join(',\n')}\n}\n`);
const wants = (k) => out[k].length < WANT[k], busy = () => Object.keys(WANT).some(wants);
const starts = Object.keys(JSON.parse(readFileSync(at('openings.json'), 'utf8')));
const seen = new Set(Object.values(out).flat().map((x) => (typeof x === 'string' ? x : x.fen).split(' ')[0]));
const cut = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const add = (k, x) => { if (wants(k)) { out[k].push(x); save(); } };

async function game() {
  const g = new Chess(`${starts[Math.floor(random() * starts.length)].split(' ').slice(0, 2).join(' ')} - - 0 8`);
  for (let ply = 0; ply < 90 && !g.isGameOver() && busy(); ply++) {
    const fen = g.fen(), { lines } = await e.analyse(fen, { nodes: 10_000, multipv: 4 });
    if (!lines.length) return;
    const [a, b] = lines, key = fen.split(' ')[0], last = g.history({ verbose: true }).at(-1), win = winOf(a);
    const back = last?.captured && a.pv[0].slice(2, 4) === last.to, choice = g.moves().length;
    if (b && ply > 2 && !back && !seen.has(key)) {
      const after = new Chess(fen); after.move(cut(a.pv[0]));
      if (wants('only') && win >= 42 && win <= 75 && winOf(b) <= 18 && choice >= 12 && !g.inCheck()) {
        seen.add(key);
        const { lines: [x, y] } = await e.analyse(fen, { nodes: 250_000, multipv: 2 });
        if (x.pv[0] === a.pv[0] && winOf(x) >= 42 && winOf(y) <= 18) add('only', { fen, uci: x.pv[0] });
      } else if (wants('brilliant') && last && win >= 50 && win <= 97 && findSacrifice(toMoves(after)[0], undefined)) {
        const c = new Chess(last.before); c.move(last); c.move(cut(a.pv[0]));
        const { moves } = await reviewGame(toMoves(c), e, { nodes: 200_000 });
        if (moves[1].rating === 'brilliant') {
          // And once more, longer: it must still be the best move.
          const { lines: [x] } = await e.analyse(fen, { nodes: 800_000, multipv: 1 });
          if (x.pv[0] === a.pv[0]) { seen.add(key); add('brilliant', { fen: last.before, lead: last.lan, uci: a.pv[0] }); }
        }
      } else if (ply > 14 && !g.inCheck() && random() < 0.15 && ((wants('convert') && win > 84 && win < 93) || (wants('hold') && win > 14 && win < 26))) {
        const k = win > 50 ? 'convert' : 'hold', { lines: [x] } = await e.analyse(fen, { nodes: 400_000, multipv: 1 }), w = winOf(x);
        if (k === 'convert' ? w > 84 && w < 94 : w > 12 && w < 26) { add(k, fen); return; }
      }
    }
    const r = random(), all = g.moves({ verbose: true });
    g.move(r < 0.05 ? all[Math.floor(random() * all.length)].lan : lines[r < 0.6 ? 0 : Math.floor(random() * lines.length)].pv[0]);
    if (win > 97 || win < 3) return;
  }
}
await Promise.all(Array.from({ length: 6 }, async () => { while (busy()) await game().catch((x) => { if (!(x instanceof Error)) throw x; console.error(x.message); }); }));
save();
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
process.exit(0);
