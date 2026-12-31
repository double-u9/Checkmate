/** Chess from zero: every lesson is played on the board, and none is only read. */
import { Chess, type Move, type Square } from 'chess.js';

export type Goal = 'stars' | 'take' | 'promote' | 'check' | 'mate' | 'out' | 'castle' | 'passant' | 'free' | 'richest' | 'save' | 'one' | 'hunt';
export interface Step {
  fen: string; say: string; goal: Goal;
  stars?: string[];
  /** Black takes a piece that lands where it can be taken. */
  guard?: boolean;
  /** The moves that are right, for 'one', and the way through, for 'hunt'. */
  ok?: string[];
  /** What a right move is worth saying about. */
  well?: string;
}
export interface Lesson { id: string; name: string; about: string; who: string; steps: Step[] }
export interface Chapter { name: string; lessons: Lesson[] }
/** The six who teach. Their letter is their piece. */
export const TEACHERS: Record<string, string> = { p: 'Pip', r: 'Boulder', n: 'Hop', b: 'Slant', q: 'Blaze', k: 'Rex' };

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const COURSE: Chapter[] = [
  { name: 'The pieces', lessons: [
    { id: 'rook', who: 'r', name: 'The rook', about: 'Straight lines, as far as it likes', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a6'], say: 'I am Boulder, the rook. I roll in straight lines, as far as I like. Take me to the star.' },
      { goal: 'stars', fen: '8/8/8/8/4R3/8/8/8 w - - 0 1', stars: ['e7', 'b7', 'b2'], say: 'Up, down, left or right. Never at an angle. Three stars, three moves.' },
      { goal: 'stars', fen: '8/8/8/8/8/P7/8/R1P5 w - - 0 1', stars: ['a6', 'c6'], say: 'I cannot roll through a friend. Find a way round.' },
    ] },
    { id: 'bishop', who: 'b', name: 'The bishop', about: 'Slanted lines, always on one colour', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['g5'], say: 'I am Slant, the bishop. I only move at an angle, as far as I like.' },
      { goal: 'stars', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', stars: ['g7', 'f8', 'a3'], say: 'I started on a dark square, so I stay on the dark squares all my life.' },
      { goal: 'stars', fen: '8/8/8/8/8/8/8/2B2B2 w - - 0 1', stars: ['f4', 'c4', 'h6'], say: 'That is why there are two of us. One for each colour.' },
    ] },
    { id: 'queen', who: 'q', name: 'The queen', about: 'The strongest piece on the board', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['d5', 'g8'], say: 'I am Blaze, the queen. I move like the rook and like the bishop.' },
      { goal: 'stars', fen: '8/8/8/3P4/8/8/3P4/3Q4 w - - 0 1', stars: ['h5', 'e8', 'a4'], say: 'Three stars. I can do it in three moves. Can you?' },
      { goal: 'stars', fen: '8/8/2P5/8/1Q6/8/8/8 w - - 0 1', stars: ['b8', 'h2', 'h7', 'd3'], say: 'I am worth more than any other piece, so look after me. One more round.' },
    ] },
    { id: 'king', who: 'k', name: 'The king', about: 'One step at a time, and never into danger', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['e2', 'f3'], say: 'I am Rex, the king. One step at a time, in any direction. I am slow, but the whole game is about me.' },
      { goal: 'stars', fen: '8/8/8/8/4n3/8/8/4K3 w - - 0 1', stars: ['e3', 'd4'], say: 'I may never step onto a square where I can be taken. The board shows only the safe steps.' },
      { goal: 'stars', fen: '3r4/8/8/8/4K3/8/8/8 w - - 0 1', stars: ['e7', 'd8'], say: 'That rook guards a whole line. Walk up to it, then take it.' },
    ] },
    { id: 'knight', who: 'n', name: 'The knight', about: 'Two steps and one to the side', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/8/6N1 w - - 0 1', stars: ['f3', 'g5'], say: 'I am Hop, the knight. Two squares straight, then one to the side.' },
      { goal: 'stars', fen: '8/8/8/8/8/2PPP3/2PNP3/2PPP3 w - - 0 1', stars: ['f3', 'b3'], say: 'I jump! Nobody else on the board can do that.' },
      { goal: 'stars', fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', stars: ['d5'], say: 'The square next to me is the hardest one to reach. It takes three hops.' },
    ] },
    { id: 'pawn', who: 'p', name: 'The pawn', about: 'Small, brave, and one day a queen', steps: [
      { goal: 'stars', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', stars: ['e4', 'e5'], say: 'I am Pip, the pawn. I walk forward, one step. My very first move may be two steps.' },
      { goal: 'take', fen: '8/8/8/2p5/3p4/2p5/1P6/8 w - - 0 1', say: 'I walk straight, but I take at an angle. Take all three.' },
      { goal: 'promote', fen: '8/8/8/P7/8/8/8/8 w - - 0 1', say: 'I never go back. But when I reach the other side, I turn into any piece I want. Choose a queen!' },
    ] },
  ] },
  { name: 'Taking and staying safe', lessons: [
    { id: 'taking', who: 'r', name: 'Taking', about: 'Land on a piece and it is yours', steps: [
      { goal: 'take', fen: '8/3p4/8/8/8/3n4/8/3R3b w - - 0 1', say: 'You take a piece by landing on its square. Take all three.' },
      { goal: 'take', fen: '8/8/1p4p1/8/3n4/8/1b6/Q7 w - - 0 1', say: 'Now with the queen. Four pieces, four moves.' },
      { goal: 'take', fen: '8/8/8/3r1b2/8/4p3/2p5/N7 w - - 0 1', say: 'And now with the knight.' },
    ] },
    { id: 'safe', who: 'p', name: 'Is it guarded?', about: 'Look before you take', steps: [
      { goal: 'free', fen: '4k3/2p5/1p1r4/6n1/8/8/3Q4/4K3 w - - 0 1', say: 'Two pieces can be taken, but a friend guards one of them. Take the one that is free.', well: 'Free of charge. Always ask first: who guards it?' },
      { goal: 'free', fen: '4k3/pp3p2/2n5/7r/8/5B2/8/4K3 w - - 0 1', say: 'The bishop sees two pieces. Which one has no guard?', well: 'Right. The other one had a guard behind it.' },
      { goal: 'stars', guard: true, fen: '8/8/8/2b5/8/8/8/R7 w - - 0 1', stars: ['e1', 'e8'], say: 'Reach both stars, and never stop where the bishop can take you.' },
    ] },
    { id: 'save', who: 'n', name: 'Under attack', about: 'Save a piece that is in danger', steps: [
      { goal: 'save', fen: '4k3/8/8/8/1b6/8/3R4/6K1 w - - 0 1', say: 'The bishop wants your rook. Move it to a safe square, or find something better.', well: 'Safe. After each move of theirs, ask: what does it attack?' },
      { goal: 'save', fen: '4k3/8/8/6p1/5N2/8/8/4K3 w - - 0 1', say: 'A pawn attacks the knight. Jump to safety.', well: 'Good hop.' },
      { goal: 'save', fen: 'r3k3/8/8/8/N7/8/1P6/4K3 w - - 0 1', say: 'This time a friend can help. Guard the knight, or move it away.', well: 'Now it costs them something to take.' },
    ] },
    { id: 'worth', who: 'q', name: 'What a piece is worth', about: 'Pawn 1, knight and bishop 3, rook 5, queen 9', steps: [
      { goal: 'richest', fen: '4k3/6p1/1q6/8/3B4/8/8/4K3 w - - 0 1', say: 'A pawn is 1. A knight and a bishop are 3. A rook is 5, and a queen is 9. Take the biggest prize.', well: 'Nine points in one move.' },
      { goal: 'richest', fen: '6k1/8/8/5b2/3N4/1r6/8/4K3 w - - 0 1', say: 'Two pieces, nobody guards them. Which one is worth more?', well: 'Five is more than three.' },
      { goal: 'richest', fen: '4k3/8/2p5/1p1r4/2P5/8/8/4K3 w - - 0 1', say: 'One pawn against two guarded pieces. It costs you only one point, so take the big one.', well: 'A pawn for a rook is a wonderful trade.' },
    ] },
  ] },
  { name: 'The king in danger', lessons: [
    { id: 'check', who: 'b', name: 'Check', about: 'An attack on the king', steps: [
      { goal: 'check', fen: '4k3/8/8/8/8/8/8/R5K1 w - - 0 1', say: 'When you attack the king, that is check. Give check with the rook.', well: 'Check! They have to answer it at once.' },
      { goal: 'check', fen: '4k3/8/8/8/8/3B4/8/4K3 w - - 0 1', say: 'Now with the bishop, from far away.', well: 'Check, from the other side of the board.' },
      { goal: 'check', fen: '4k3/8/8/3N4/8/8/8/4K3 w - - 0 1', say: 'And with the knight. Nobody can stand in the way of a knight.', well: 'Check. The king has to move.' },
    ] },
    { id: 'out', who: 'k', name: 'Out of check', about: 'Run, block, or take', steps: [
      { goal: 'one', ok: ['e1d1', 'e1f1', 'e1d2', 'e1f2'], fen: '4r1k1/8/8/8/8/8/8/4K3 w - - 0 1', say: 'I am in check! First way out: run.', well: 'I am out of the line. Thank you.' },
      { goal: 'one', ok: ['f1e2'], fen: '4r1k1/8/8/8/8/8/3P1P2/2BQKB2 w - - 0 1', say: 'Second way: put someone in between. Do not use the queen for that, she is worth too much.', well: 'Blocked. They cannot see me any more.' },
      { goal: 'one', ok: ['b5e8'], fen: '4r1k1/8/8/1B6/8/8/3P1P2/3RKR2 w - - 0 1', say: 'The third way is the best one: take the piece that gives check.', well: 'No attacker, no check.' },
    ] },
    { id: 'mate', who: 'q', name: 'Checkmate', about: 'Check, and no way out', steps: [
      { goal: 'mate', fen: '6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1', say: 'Check with no way out is checkmate, and the game is won. This king is stuck behind his own pawns.', well: 'Mate on the back row. You will use this one for years.' },
      { goal: 'mate', fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1', say: 'The king and I work together. Put me right in front of him, where Rex guards me.', well: 'He cannot take me, and he cannot run.' },
      { goal: 'mate', fen: '7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', say: 'One rook holds the row, the other one gives check.', well: 'Two rooks need no help from anyone.' },
      { goal: 'mate', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', say: 'A real game, after three moves. Slant and I look at the same pawn.', well: 'The scholar’s mate. Now you also know what to watch out for.' },
    ] },
    { id: 'stalemate', who: 'k', name: 'Stalemate', about: 'The trap that turns a win into a draw', steps: [
      { goal: 'mate', fen: 'k7/8/1K6/8/8/8/8/6Q1 w - - 0 1', say: 'If they have no move and are not in check, it is a draw. Give mate, not stalemate.', well: 'Check first, and no way out. That is a win.' },
      { goal: 'mate', fen: '5k2/5P2/5K2/8/8/8/8/R7 w - - 0 1', say: 'Careful: a quiet move leaves him with nothing, and the win is gone.', well: 'No draw for him today.' },
    ] },
  ] },
  { name: 'Playing a real game', lessons: [
    { id: 'castle', who: 'k', name: 'Castling', about: 'The king hides, the rook wakes up', steps: [
      { goal: 'castle', fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K2R w K - 0 1', say: 'Once in a game I may move two squares toward a rook, and the rook jumps over me. Move me two squares.', well: 'I am safe behind my pawns, and Boulder is awake.' },
      { goal: 'castle', fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/R3K3 w Q - 0 1', say: 'It works on the long side too.', well: 'The long way round. Just as good.' },
      { goal: 'castle', fen: '2r1k3/pp1ppppp/8/8/8/8/PP1PPPPP/R3K2R w KQ - 0 1', say: 'I may not cross a square that they attack, and I may not land on one. One side is open. Which one?', well: 'Right. That rook was watching the other side.' },
    ] },
    { id: 'passant', who: 'p', name: 'En passant', about: 'The strangest move in chess', steps: [
      { goal: 'passant', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', say: 'That pawn has just moved two steps, right past me. I may take it as if it had moved one. Only now, not later!', well: 'Most people learn this one when somebody does it to them.' },
      { goal: 'passant', fen: 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', say: 'Two pawns stand next to me. The one on the right moved last.', well: 'Only the pawn that moved last can be taken this way.' },
    ] },
    { id: 'fork', who: 'n', name: 'The fork', about: 'One move, two attacks', steps: [
      { goal: 'one', ok: ['d5c7'], fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', say: 'My favourite trick. Attack the king and the rook with one hop.', well: 'He has to move the king, and the rook is mine.' },
      { goal: 'one', ok: ['e4e5'], fen: '4k3/8/3r1n2/8/4P3/3P4/8/4K3 w - - 0 1', say: 'A pawn can do it too. Attack two pieces with one step.', well: 'Two big ones afraid of one small pawn.' },
      { goal: 'one', ok: ['d1a4'], fen: '4k3/pp3ppp/8/8/1b6/8/PP3PPP/3Q2K1 w - - 0 1', say: 'And I am the queen of forks. Find my move that gives check and attacks the bishop too.', well: 'They must answer the check, and then the bishop falls.' },
    ] },
    { id: 'ladder', who: 'r', name: 'The ladder', about: 'How two rooks win every time', steps: [
      { goal: 'hunt', ok: ['b1b5', 'a4a6', 'b5b7', 'a6a8'], fen: '8/8/8/3k4/R7/8/8/1R4K1 w - - 0 1', say: 'We climb like feet on a ladder. One of us closes a row, the other one gives check on the next. Push him to the edge.', well: 'Step, step, mate. It works every time.' },
    ] },
    { id: 'opening', who: 'q', name: 'The first moves', about: 'The middle, your pieces, your king', steps: [
      { goal: 'one', ok: ['e2e4', 'd2d4', 'c2c4', 'g1f3'], fen: START, say: 'A real game at last. First rule: reach for the middle.', well: 'The middle is yours. From there everything goes everywhere.' },
      { goal: 'one', ok: ['g1f3', 'b1c3', 'f1c4', 'f1b5'], fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', say: 'Second rule: bring out your knights and bishops. Not me, not yet.', well: 'One more friend in the game.' },
      { goal: 'castle', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', say: 'Third rule: hide the king early.', well: 'That is an opening. You are ready to play.' },
    ] },
  ] },
];
export const LESSONS = COURSE.flatMap((c) => c.lessons);
export const WORTH: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface Going { fen: string; stars: string[]; moves: string[] }
export interface Answer { next: Going; done: boolean; san: string; /** Why the move is taken back. */ no?: string }
/** Boards with a single piece on them are fine here. */
export const loose = (fen: string) => new Chess(fen, { skipValidation: true });
export const begin = (s: Step): Going => ({ fen: s.fen, stars: s.stars ?? [], moves: [] });
/** White moves again and again. */
const again = (fen: string) => { const p = fen.split(' '); return [p[0], 'w', p[2], '-', '0', '1'].join(' '); };
const pieces = (g: Chess, color: 'w' | 'b') => g.board().flat().filter((x) => x && x.color === color).map((x) => x!);
const hanging = (g: Chess) => pieces(g, 'w').filter((x) => x.type !== 'k' && g.isAttacked(x.square, 'b') && !(g.isAttacked(x.square, 'w') && Math.min(...g.attackers(x.square, 'b').map((a) => WORTH[g.get(a)!.type] || 9)) >= WORTH[x.type]));
/** The most valuable piece that a move could take. */
const best = (g: Chess) => Math.max(0, ...g.moves({ verbose: true }).map((m) => WORTH[m.captured ?? 'k']));

/** The defender runs to the square with the most room, and to the middle. */
function run(g: Chess): string {
  const room = (sq: string) => -Math.abs(sq.charCodeAt(0) - 100.5) - Math.abs(Number(sq[1]) - 4.5);
  return g.moves({ verbose: true }).sort((a, b) => Number(!!b.captured) - Number(!!a.captured) || room(b.to) - room(a.to) || (a.to < b.to ? -1 : 1))[0].lan;
}

export function answer(s: Step, at: Going, uci: string): Answer | null {
  const g = loose(at.fen);
  let m: Move;
  const before = best(g);
  try { m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
  const stars = at.stars.filter((x) => x !== m.to), moves = [...at.moves, m.lan];
  const no = (why: string): Answer => ({ next: at, done: false, san: m.san, no: why });
  const yes = (done: boolean, fen = again(g.fen())): Answer => ({ next: { fen, stars, moves }, done, san: m.san });
  const one = (right: boolean, why: string) => (right ? yes(true, g.fen()) : no(why));
  if (s.guard && g.isAttacked(m.to as Square, 'b')) return no('Careful, that square is guarded. The piece would be taken.');
  switch (s.goal) {
    case 'stars': return yes(!stars.length);
    case 'take': return yes(!pieces(g, 'b').length);
    case 'promote': return yes(!!m.promotion);
    case 'check': return one(g.inCheck() && !hanging(g).length, g.inCheck() ? 'It is check, but the piece would be taken.' : 'That does not attack the king.');
    case 'mate': return one(g.isCheckmate(), g.isStalemate() ? 'Stalemate! No check, and no move left. That is only a draw.' : g.inCheck() ? 'Check, but there is still a way out.' : 'The king is not even in check.');
    case 'castle': return one(m.isKingsideCastle() || m.isQueensideCastle(), 'Move the king two squares toward a rook.');
    case 'passant': return one(m.isEnPassant(), 'Take the pawn that has just run past.');
    case 'free': return one(!!m.captured && !g.isAttacked(m.to, 'b'), m.captured ? 'That one has a guard. You would be taken next.' : 'Take a piece this time.');
    case 'richest': return one(!!m.captured && WORTH[m.captured] === before, m.captured ? 'You can get more than that.' : 'Take a piece this time.');
    case 'save': return one(!hanging(g).length, 'It can still be taken for nothing.');
    case 'one': return one(s.ok!.includes(uci.slice(0, 4)), 'Allowed, but not what we are looking for.');
    default: {
      if (g.isCheckmate()) return yes(true, g.fen());
      if (g.isStalemate()) return no('Stalemate! No check, and no move left. That is only a draw.');
      if (hanging(g).length) return no('The king would take that rook.');
      g.move(run(g)); return yes(false, g.fen());
    }
  }
}

/** The shortest way to the goal from here. */
export function way(s: Step, at: Going): string[] | null {
  if (s.goal === 'hunt') return at.moves.every((m, i) => m === s.ok![i]) ? s.ok!.slice(at.moves.length) : null;
  const seen = new Set<string>(), key = (x: Going) => x.fen + x.stars.join();
  let edge: { x: Going; w: string[] }[] = [{ x: at, w: [] }]; seen.add(key(at));
  for (let depth = 0; depth < 8 && edge.length; depth++) {
    const next: typeof edge = [];
    for (const { x, w } of edge) for (const m of loose(x.fen).moves({ verbose: true })) {
      if (m.promotion && m.promotion !== 'q') continue;
      const a = answer(s, x, m.lan); if (!a || a.no) continue;
      if (a.done) return [...w, m.lan];
      const k = key(a.next); if (!seen.has(k)) { seen.add(k); next.push({ x: a.next, w: [...w, m.lan] }); }
    }
    edge = next;
  }
  return null;
}
/** Three stars for the shortest way without help. */
export const grade = (moves: number, fewest: number, slips: number) => Math.max(1, 3 - (moves > fewest ? 1 : 0) - (moves > fewest + 2 ? 1 : 0) - (slips > 0 ? 1 : 0) - (slips > 2 ? 1 : 0));
