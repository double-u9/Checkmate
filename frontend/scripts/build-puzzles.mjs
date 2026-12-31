/** Makes public/data/puzzles.json: puzzles found in games the engine plays against itself at a weak setting.
 *  Nothing comes from another site, so nothing needs a licence. A position is kept only when one move wins and no
 *  other move comes close, and every answer is checked again with a search about ten times longer.
 *
 *  node scripts/build-puzzles.mjs [how many] [first random number] */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { nodeEngine } from '../tests/engine-node.ts';
import { winOf } from '../src/core/winprob.ts';
import { materialSwing, sanLine } from '../src/core/explain.ts';

const FILE = new URL('../public/data/puzzles.json', import.meta.url);
const WANT = Number(process.argv[2] ?? 400), QUICK = 12_000, FIRM = 300_000;
let seed = Number(process.argv[3] ?? 1);
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const table = JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8'));
const starts = Object.keys(table);
const found = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];
const seen = new Set(found.map((p) => p.fen.split(' ')[0]));

/** One move is right: it wins, and the next best does not. */
const only = (lines) => {
  const [a, b] = lines;
  if (!a) return false;
  const win = winOf(a), next = b ? winOf(b) : 0;
  return a.mate > 0 ? !(b?.mate > 0) && next < 80 : win >= 78 && next <= 58;
};

async function solve(e, fen) {
  const g = new Chess(fen), line = [], side = g.turn();
  let first;
  for (let turn = 0; turn < 5; turn++) {
    const { lines } = await e.analyse(g.fen(), { nodes: FIRM, multipv: 2 });
    const mates = lines[0]?.mate === 1;
    // Any mate ends a puzzle, so the last move of a mate may have company.
    if (!only(lines) && !(mates && line.length)) break;
    first ??= lines[0];
    const move = lines[0].pv[0];
    line.push(move); g.move(move);
    if (g.isGameOver()) break;
    const { lines: back } = await e.analyse(g.fen(), { nodes: FIRM / 3, multipv: 1 });
    line.push(back[0].pv[0]); g.move(back[0].pv[0]);
  }
  if (!g.isCheckmate() && line.length % 2 === 0) line.pop();
  if (!first || !line.length) return null;
  const goal = first.mate > 0 ? 'mate' : 'win';
  const end = new Chess(fen); line.forEach((m) => end.move(m));
  if (goal === 'mate' && !end.isCheckmate()) return null;
  const gain = materialSwing(fen, sanLine(fen, line), side);
  if (goal === 'win' && gain < 2) return null;
  return { line, goal, gain };
}

/** How hard: how much the engine must look before it sees the first move. */
async function level(e, fen, move) {
  for (const [i, nodes] of [60, 900].entries()) {
    const { lines } = await e.analyse(fen, { nodes, multipv: 1 });
    if (lines[0]?.pv[0] === move) return i + 1;
  }
  return 3;
}

async function game(e) {
  const [board, turn] = starts[Math.floor(random() * starts.length)].split(' ');
  const g = new Chess(`${board} ${turn} ${castling(board)} - 0 8`);
  let was = 50, before = null, lead = null;
  for (let ply = 0; ply < 90 && !g.isGameOver(); ply++) {
    const fen = g.fen(), { lines } = await e.analyse(fen, { nodes: QUICK, multipv: 4 });
    if (!lines.length) return;
    const win = winOf(lines[0]);
    // The last move let something through, and it was not a plain capture that anyone would take back.
    const back = lead && lines[0].pv[0].slice(2, 4) === lead.slice(2, 4);
    if (lead && win - was > 22 && only(lines) && !back && !seen.has(fen.split(' ')[0]) && g.moves().length > 4) {
      const s = await solve(e, fen);
      if (s && s.line[0] === lines[0].pv[0]) {
        seen.add(fen.split(' ')[0]);
        const p = { fen: before, lead, line: s.line, goal: s.goal, gain: s.gain, level: await level(e, fen, s.line[0]) };
        found.push(p);
      }
    }
    // A weak player: mostly sensible, sometimes careless.
    const all = g.moves({ verbose: true }), r = random();
    const move = r < 0.1 ? all[Math.floor(random() * all.length)].lan : lines[r < 0.55 ? 0 : Math.floor(random() * lines.length)].pv[0];
    const listed = lines.find((l) => l.pv[0] === move);
    was = 100 - (listed ? winOf(listed) : Math.min(...lines.map(winOf)));
    before = fen; lead = move;
    g.move(move);
    if (win > 97 || win < 3) return;
  }
}
/** The table has no castling rights. Kings and rooks at home may still castle. */
function castling(board) {
  const rows = board.split('/'), wide = (r) => r.replace(/\d/g, (n) => '1'.repeat(n)), w = wide(rows[7]), b = wide(rows[0]);
  const s = (w[4] === 'K' ? (w[7] === 'R' ? 'K' : '') + (w[0] === 'R' ? 'Q' : '') : '') + (b[4] === 'k' ? (b[7] === 'r' ? 'k' : '') + (b[0] === 'r' ? 'q' : '') : '');
  return s || '-';
}

const save = () => writeFileSync(FILE, `[\n${found.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
await Promise.all(Array.from({ length: 3 }, async () => {
  const e = nodeEngine();
  while (found.length < WANT) {
    await game(e).catch((x) => { if (!(x instanceof Error)) throw x; console.error(x.message); });
    save();
  }
  e.close();
}));
save();
const count = (k) => found.reduce((o, p) => ({ ...o, [p[k]]: (o[p[k]] ?? 0) + 1 }), {});
console.log(found.length, count('level'), count('goal'), found.map((p) => p.line.length).reduce((a, b) => a + b, 0) / found.length);
