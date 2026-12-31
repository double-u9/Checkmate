/** node scripts/check-lines.ts [part of parts]. Asks the engine about every move of the opening lines that is yours to learn, and lists the ones that give something away. */
import { Chess } from 'chess.js';
import { REPERTOIRES } from '../src/core/repertoire.ts';
import { nodeEngine } from '../tests/engine-node.ts';

const uci = nodeEngine(), seen = new Set<string>(), [part = 0, of = 1] = process.argv.slice(2).map(Number);
const known = new Map<string, Promise<Awaited<ReturnType<typeof uci.analyse>>>>(), look = (fen: string) => { if (!known.has(fen)) known.set(fen, uci.analyse(fen, { nodes: 150_000 })); return known.get(fen)!; };
const cp = (l: { cp?: number; mate?: number }) => l.mate !== undefined ? (l.mate > 0 ? 2000 : -2000) : l.cp!;
for (const r of REPERTOIRES.filter((_, i) => i % of === part)) for (const l of r.lines) {
  const g = new Chess();
  for (const [i, san] of l.moves.entries()) {
    const fen = g.fen(), m = g.move(san), key = fen + san; if (seen.has(key)) continue; seen.add(key);
    const a = await look(fen), b = await look(m.after);
    const gave = cp(a.lines[0]) + cp(b.lines[0] ?? { cp: 0 }), own = (i % 2 === 0) === (r.side === 'w');
    if (gave > (own ? 45 : 90)) console.log(`${r.id} / ${l.name}: ${i + 1}. ${san} gives ${gave} (${own ? 'yours' : 'theirs'}), best ${a.lines[0].pv.slice(0, 3).join(' ')}`);
  }
}
uci.close();
