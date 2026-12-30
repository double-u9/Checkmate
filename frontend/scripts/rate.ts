// Prints the rating of every move: node scripts/rate.ts <classic id | file.pgn> [nodes]
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/core/classics.ts';
import { openingLookup } from '../src/core/openings.ts';
import { reviewGame, toMoves } from '../src/core/review.ts';
import { pool } from '../tests/engine-node.ts';

const book = openingLookup(JSON.parse(readFileSync(new URL('../public/data/openings.json', import.meta.url), 'utf8')));
const e = pool(4);
const [arg, nodes = '200000'] = process.argv.slice(2);
for (const id of arg.split(',')) {
  const g = new Chess();
  g.loadPgn(CLASSICS.find((c) => c.id === id)?.pgn ?? readFileSync(id, 'utf8'));
  const t = Date.now();
  const r = await reviewGame(toMoves(g), e, { nodes: Number(nodes), book });
  console.log(`\n# ${id}  ${r.white.accuracy.toFixed(1)} / ${r.black.accuracy.toFixed(1)}  ${r.opening?.name}  ${Date.now() - t}ms`);
  for (const m of r.moves) if (process.env.ALL || !['book', 'best', 'excellent', 'good'].includes(m.rating))
    console.log(`${Math.ceil(m.ply / 2)}${m.side === 'w' ? '.' : '...'} ${m.san.padEnd(7)} ${m.rating.padEnd(10)} -${m.loss.toFixed(1).padStart(4)} ${m.winBefore.toFixed(0)}->${m.winAfter.toFixed(0)} | ${m.explanation}`);
}
e.close();
