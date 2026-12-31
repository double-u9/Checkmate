/** An opponent that plays the way you do: your own moves where you had them, and your habits and your slips everywhere else. */
import { Chess } from 'chess.js';
import { parseBoard } from './board.ts';
import type { EngineLine, Side } from './types.ts';
import { winOf } from './winprob.ts';

export interface OwnMoves { moves: string[]; side: Side; against: string; fromStart: boolean }
export interface Twin {
  games: number;
  /** What you played in each position that you had, and against whom last. */
  known: Map<string, { san: Record<string, number>; against: string }>;
  /** How much more often than other players you move each piece, take, and check. Zero is as often as they do. */
  likes: Record<string, number>;
  /** Win chance given away per move, in the opening, the middlegame and the endgame. */
  slack: [number, number, number];
}
export const TWIN_NEEDS = 3;
/** How often a move of each kind is played in ordinary games. */
const USUAL: Record<string, number> = { p: 0.29, n: 0.19, b: 0.16, r: 0.14, q: 0.12, k: 0.1, x: 0.21, '+': 0.06 };
const place = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
/** The loss that stands behind an accuracy: the accuracy formula, turned around. */
const lossOf = (acc: number) => Math.max(0.5, -Math.log((Math.min(99, acc) + 3.1669) / 103.1668) / 0.04354);

export function makeTwin(games: OwnMoves[], accuracy: (number | null)[] = []): Twin {
  const known: Twin['known'] = new Map(), n: Record<string, number> = {};
  let all = 0, used = 0;
  for (const g of games) {
    if (!g.fromStart || g.moves.length < 10) continue;
    used++;
    const c = new Chess();
    for (const san of g.moves) {
      const key = place(c.fen()), own = c.turn() === g.side; let m;
      try { m = c.move(san); } catch { break; }
      if (!own) continue;
      const k = known.get(key) ?? { san: {}, against: '' }; k.san[m.san] = (k.san[m.san] ?? 0) + 1; k.against = g.against; known.set(key, k);
      all++; n[m.piece] = (n[m.piece] ?? 0) + 1; if (m.captured) n.x = (n.x ?? 0) + 1; if (/[+#]/.test(m.san)) n['+'] = (n['+'] ?? 0) + 1;
    }
  }
  const likes = Object.fromEntries(Object.entries(USUAL).map(([k, u]) => [k, Math.max(-1, Math.min(1, Math.log2(((n[k] ?? 0) + u * 40) / (all + 40) / u)))]));
  const slack = [0, 1, 2].map((i) => lossOf(accuracy[i] ?? 80)) as Twin['slack'];
  return { games: used, known, likes, slack };
}

export interface Answer { uci: string; /** The opponent of the game that this move comes from. */ from?: string }
export function twinMove(fen: string, best: string, lines: EngineLine[], twin: Twin, random: () => number): Answer {
  const had = twin.known.get(place(fen));
  if (had) {
    const list = Object.entries(had.san); let r = random() * list.reduce((a, [, k]) => a + k, 0);
    const san = (list.find(([, k]) => (r -= k) < 0) ?? list[0])[0], m = new Chess(fen).move(san);
    return { uci: m.from + m.to + (m.promotion ?? ''), from: had.against };
  }
  const open = lines.filter((l) => l.pv[0]);
  if (open.length < 2 || (open[0].mate !== undefined && open[0].mate > 0 && open[0].mate <= 2)) return { uci: best };
  const men = parseBoard(fen).filter((p) => p && !/[pk]/i.test(p)).length, ply = Number(fen.split(' ')[5]);
  const slack = twin.slack[men <= 6 ? 2 : ply <= 10 ? 0 : 1], top = winOf(open[0]);
  const weights = open.map((l) => {
    const m = new Chess(fen).move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] });
    const taste = twin.likes[m.piece] + (m.captured ? twin.likes.x : 0) + (/[+#]/.test(m.san) ? twin.likes['+'] : 0);
    return Math.exp(-Math.abs(top - winOf(l)) / slack + taste * 0.7);
  });
  let r = random() * weights.reduce((a, b) => a + b, 0);
  const i = weights.findIndex((w) => (r -= w) < 0);
  return { uci: open[Math.max(0, i)].pv[0] };
}
