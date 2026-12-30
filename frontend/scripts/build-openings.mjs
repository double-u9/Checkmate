// Usage: node scripts/build-openings.mjs <path to lichess-org/chess-openings>
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
const table = {};
for (const f of 'abcde') {
  for (const row of readFileSync(`${process.argv[2]}/${f}.tsv`, 'utf8').trim().split('\n').slice(1)) {
    const [eco, name, pgn] = row.split('\t');
    const g = new Chess();
    g.loadPgn(pgn);
    table[g.fen().split(' ').slice(0, 2).join(' ')] = [eco, name];
  }
}
writeFileSync(new URL('../public/data/openings.json', import.meta.url), JSON.stringify(table));
console.log(Object.keys(table).length, 'positions');
