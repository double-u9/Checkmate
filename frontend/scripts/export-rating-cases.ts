/** Writes backend/tests/shared/rating_cases.json: real engine lines and the rating each move got here.
 *  The Python port has to give the same answers. Run: node scripts/export-rating-cases.ts */
import { mkdirSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { CLASSICS } from '../src/core/classics.ts';
import { judge, type MoveContext } from '../src/core/classify.ts';
import { toMoves } from '../src/core/review.ts';
import type { EngineLine } from '../src/core/types.ts';
import { READING, winOf } from '../src/core/winprob.ts';
import { pool } from '../tests/engine-node.ts';

const EXTRA = [
  '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1',
  '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0',
  '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be2 Bg7 7. O-O O-O 8. Bg5 Nxe4 9. Nxe4 Bxd4 10. Qxd4 Nc6 11. Qd2 f6 12. Bh6 Rf7 13. Nc3 Be6 14. Rad1 Qa5 15. b3 Raf8 *',
];
READING.lift = 0; // the server runs the full-size engine, which reads advantages in full
const engine = pool(4);
const short = (l: EngineLine[]) => l.map(({ cp, mate, pv }) => ({ ...(mate === undefined ? { cp } : { mate }), pv: pv.slice(0, 1) }));
const out: unknown[] = [], count: Record<string, number> = {};
for (const pgn of [...CLASSICS.map((c) => c.pgn), ...EXTRA]) {
  const g = new Chess(); g.loadPgn(pgn);
  const moves = toMoves(g), fens = [moves[0].before, ...moves.map((m) => m.after)];
  const look = (fen: string, multipv = 3) => new Chess(fen).moves().length ? engine.analyse(fen, { nodes: 60_000, multipv }) : Promise.resolve({ fen, lines: [] as EngineLine[] });
  const seen = await Promise.all(fens.map((f) => look(f)));
  let previous: MoveContext['previous'];
  for (const [i, move] of moves.entries()) {
    const ctx: MoveContext = { move, before: seen[i], after: seen[i + 1], previous };
    let j = judge(ctx);
    if (j.wantsProbe) {
      const t = new Chess(move.after); t.move({ from: j.wantsProbe.slice(0, 2), to: j.wantsProbe.slice(2, 4), promotion: j.wantsProbe[4] });
      const line = (await look(t.fen(), 1)).lines[0];
      if (line) { ctx.probe = { reply: j.wantsProbe, line, win: winOf(line) }; j = judge(ctx); }
    }
    count[j.rating] = (count[j.rating] ?? 0) + 1;
    out.push({
      fen: move.before, uci: move.uci, before: short(seen[i].lines), after: short(seen[i + 1].lines),
      ...(previous && { previous: { fen: previous.move.before, uci: previous.move.uci, loss: previous.loss } }),
      ...(ctx.probe && { probe: ctx.probe.win }),
      rating: j.rating, loss: Math.round(j.loss * 1000) / 1000, offer: j.offer && { accept: j.offer.accept, cost: j.offer.cost },
    });
    previous = { move, loss: j.loss };
  }
}
engine.close();
const dir = new URL('../../backend/tests/shared/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('rating_cases.json', dir), `[\n${out.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`);
console.log(out.length, 'moves', count);
