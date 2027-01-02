/** Turns engine lines into a sentence a player can use. Every claim here is checked on
 *  the board first: pieces named as won, forked or pinned really are. */
import { Chess, type Move } from 'chess.js';
import type { EngineLine, GameMove, Rating, Side } from './types.ts';
import {
  attacks, exchange, forkTargets, idx, inCheck, material, name, other, parseBoard, PIECE_NAME, pins, VALUE,
} from './board.ts';
import { winOf } from './winprob.ts';
import { threatensMate, type Judged, type Probe } from './classify.ts';

const COLOR: Record<Side, string> = { w: 'White', b: 'Black' };

export function sanLine(fen: string, pv: string[], max = 8): Move[] {
  const game = new Chess(fen);
  const out: Move[] = [];
  for (const uci of pv.slice(0, max)) {
    try { out.push(game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })); }
    catch { break; }
  }
  return out;
}

export function numbered(fen: string, sans: string[]): string {
  const [, turn, , , , full] = fen.split(' ');
  let n = Number(full) || 1;
  let white = turn !== 'b';
  return sans.map((s, i) => {
    const label = white ? `${n}. ${s}` : i === 0 ? `${n}... ${s}` : s;
    if (!white) n++;
    white = !white;
    return label;
  }).join(' ');
}

const list = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

const article = (piece: string) => `a ${PIECE_NAME[piece]}`;

/** Material `side` has gained at the end of a line, once captures have settled. */
export function materialSwing(fen: string, moves: Move[], side: Side): number {
  const start = parseBoard(fen);
  const base = material(start, side) - material(start, other(side));
  let swing = 0;
  for (let i = 0; i < moves.length; i++) {
    const quiet = !moves[i + 1]?.captured && !moves[i].san.includes('+');
    if (quiet || i === moves.length - 1) {
      const b = parseBoard(moves[i].after);
      swing = material(b, side) - material(b, other(side)) - base;
      // The side to move may still have a capture pending; count it.
      const mover = other(moves[i].color);
      const pending = moves[i + 1] ? 0 : Math.max(0, ...b.map((p, sq) => (p ? exchange(b, sq, mover) : 0)));
      swing += mover === side ? pending : -pending;
    }
  }
  return swing;
}

function swingWords(swing: number): string {
  if (swing >= 8) return 'wins the queen';
  if (swing >= 5) return 'wins a rook';
  if (swing === 3) return 'wins a piece';
  if (swing >= 2) return 'wins material';
  if (swing >= 1) return 'wins a pawn';
  return '';
}

/**
 * What a line achieves for `side`, or '' when it is only positional.
 * `taken` is the piece the last move captured: taking back wins nothing.
 */
export function payoff(fen: string, line: EngineLine | undefined, side: Side, taken?: string): string {
  if (!line) return '';
  const turn = fen.split(' ')[1] as Side;
  const mate = line.mate === undefined ? undefined : turn === side ? line.mate : -line.mate;
  if (mate !== undefined && mate > 0) return mate === 1 ? 'is mate' : `forces mate in ${mate}`;
  return swingWords(materialSwing(fen, sanLine(fen, line.pv, 7), side) - (taken ? VALUE[taken] : 0));
}

/** The concrete idea behind a move, read off the board. */
export function idea(m: { before: string; after: string; from: string; to: string; san: string; side: Side; piece: string; captured?: string; promotion?: string }, previous?: { to: string; captured?: string }): string {
  if (m.san.endsWith('#')) return 'it is checkmate';
  const b0 = parseBoard(m.before), b = parseBoard(m.after);
  const them = other(m.side), to = idx(m.to);
  const targets = forkTargets(b, to);
  if (targets.length >= 2) {
    return `it forks the ${list(targets.map((t) => PIECE_NAME[b[t].toLowerCase()]))}`;
  }
  const mate = threatensMate(m.after, m.side);
  const already = threatensMate(m.before.replace(/ [wb] /, ` ${them} `), m.side);
  if (mate && !already) return `it threatens ${mate}`;
  if (m.captured && previous?.captured && previous.to === m.to && VALUE[previous.captured] >= VALUE[m.captured]) return 'it takes back';
  if (m.captured && exchange(b0, to, m.side) >= VALUE[m.captured]) return `it wins ${article(m.captured)}`;
  if (m.promotion) return `the pawn becomes a ${PIECE_NAME[m.promotion]}`;
  const was = new Set(pins(b0, them).map((p) => `${p.pinned}-${p.king}`));
  const pin = pins(b, them).find((p) => !was.has(`${p.pinned}-${p.king}`) && p.pinner === to && b[p.pinned].toLowerCase() !== 'p');
  if (pin) return `it pins the ${PIECE_NAME[b[pin.pinned].toLowerCase()]} on ${name(pin.pinned)} to the ${pin.king ? 'king' : 'queen'}`;
  if (inCheck(b, them)) return 'it gives check';
  const hit = attacks(b, to).filter((s) => b[s] && !'kp'.includes(b[s].toLowerCase()) && exchange(b, s, m.side) >= 2);
  if (hit.length) return `it attacks the ${PIECE_NAME[b[hit[0]].toLowerCase()]} on ${name(hit[0])}`;
  if (m.san.startsWith('O-O')) return 'it brings the king to safety and a rook into play';
  if (exchange(b0, idx(m.from), them) >= 2) return `it saves the ${PIECE_NAME[m.piece]}`;
  if (m.captured) return `it takes the ${PIECE_NAME[m.captured]}`;
  const home = m.side === 'w' ? '1' : '8';
  if ('nb'.includes(m.piece) && m.from[1] === home) return `it develops the ${PIECE_NAME[m.piece]}`;
  if (m.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(m.to)) return 'it takes space in the centre';
  if (m.piece === 'r') {
    const file = to % 8;
    if (![...Array(8).keys()].some((r) => b[r * 8 + file].toLowerCase() === 'p')) return `it puts the rook on the open ${m.to[0]}-file`;
  }
  return '';
}

function standing(win: number): string {
  if (win >= 85) return 'a winning position';
  if (win >= 60) return 'the better position';
  if (win > 40) return 'a level game';
  if (win > 15) return 'the worse position';
  return 'a losing position';
}

export interface ExplainInput {
  move: GameMove;
  judged: Judged;
  best?: EngineLine;
  second?: EngineLine;
  reply?: EngineLine;
  probe?: Probe;
  opening?: { name: string };
  drawn?: boolean;
  /** The move before this one, to tell taking back from winning something. */
  previous?: GameMove;
}

/** Capital and full stop. A move name such as "c6" keeps its small letter. */
const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return '';
  return (/^[a-h][1-8x]/.test(t) ? t : t[0].toUpperCase() + t.slice(1)).replace(/\.?$/, '.');
};

export function explain(i: ExplainInput): string {
  const { move, judged, best, second, reply, probe, previous } = i;
  const me = COLOR[move.side], them = COLOR[other(move.side)];
  const bestMoves = best ? sanLine(move.before, best.pv) : [];
  const bestSan = bestMoves[0]?.san;
  const replyMoves = reply ? sanLine(move.after, reply.pv) : [];
  const replySan = replyMoves[0]?.san;
  const own = idea(move, previous);
  const bestIdea = bestMoves[0] ? idea({ ...bestMoves[0], side: move.side }, previous) : '';
  const bestPay = payoff(move.before, best, move.side, previous?.captured);
  const punish = payoff(move.after, reply, other(move.side), move.captured);
  if (move.san.endsWith('#')) return judged.rating === 'forced' ? 'The only legal move, and it is checkmate.' : 'Checkmate.';

  /** A mate in sight matters more than what the move wins on the way. */
  const mates = !!best?.mate && best.mate > 0 && best.pv[0] === move.uci;

  // The same reason for both moves, or a bare check, would explain nothing.
  const why = bestPay ? `it ${bestPay}` : bestIdea === own || bestIdea === 'it gives check' ? '' : bestIdea;
  const better = bestSan && bestSan !== move.san ? sentence(`${bestSan} was stronger${why ? `: ${why}` : ''}`) : '';
  const problem = replySan
    ? punish ? sentence(`${them} has ${replySan}, which ${punish}`)
      : judged.loss > 5 ? sentence(`After ${replySan} ${me} is left with ${standing(judged.winAfter)}`) : ''
    : '';

  switch (judged.rating as Rating) {
    case 'brilliant': {
      const o = judged.offer!;
      const piece = PIECE_NAME[o.piece];
      const take = sanLine(move.after, [o.accept])[0]?.san;
      const follow = probe && probe.reply === o.accept ? sanLine(new Chess(move.after).move({ from: o.accept.slice(0, 2), to: o.accept.slice(2, 4), promotion: 'q' }).after, probe.line.pv) : [];
      const gains = follow[0] ? payoff(follow[0].before, probe!.line, move.side, o.piece) : '';
      const lead = `${me} gives up the ${piece}${o.square === move.to ? '' : ` on ${o.square}`}, and it works.`;
      const tail = take && follow[0]
        ? ` If ${take}, then ${follow[0].san}${gains ? ` ${gains}` : ` keeps ${standing(probe!.win)}`}.`
        : ` ${me} keeps ${standing(judged.winAfter)}.`;
      return lead + tail;
    }
    case 'great': {
      const alt = second ? sanLine(move.before, second.pv)[0]?.san : undefined;
      const reason = mates ? `it ${bestPay}` : own;
      const altWin = second ? winOf(second) : 50;
      return `${sentence(`The only move that keeps ${standing(judged.winBefore)}${reason ? `: ${reason}` : ''}`)}${alt ? ` The next best, ${alt}, ${standing(altWin) === standing(judged.winBefore) ? 'gives much of it away' : `leads to ${standing(altWin)}`}.` : ''}`;
    }
    case 'best':
      if (bestSan && best && best.pv[0] !== move.uci) return `${move.san} is just as strong as ${bestSan}.`;
      return bestPay && (mates || !own.includes('wins')) ? sentence(`The strongest move: it ${bestPay}`) : own ? sentence(`The strongest move: ${own}`) : 'The strongest move in the position.';
    case 'excellent':
      if (judged.winBefore < 5 && reply?.mate && best?.mate === undefined && bestSan !== move.san) return sentence(`The game was already lost, but ${bestSan} would have lasted longer`);
      return own ? sentence(`Almost as strong as the best move: ${own}`) : 'Almost as strong as the best move.';
    case 'good':
      return [own ? sentence(`A solid move: ${own}`) : 'A solid move.', better].filter(Boolean).join(' ');
    case 'book':
      return i.opening ? `Opening theory: ${i.opening.name}.` : 'Opening theory.';
    case 'forced':
      return new Chess(move.before).moves().length === 1 ? 'The only legal move.' : `The only sensible move${second ? `. Anything else leads to ${standing(winOf(second))}` : ''}.`;
    case 'tricky': {
      const line = 'Not the strongest move, but it sets a trap.';
      if (probe) {
        const m = sanLine(move.after, [probe.reply])[0];
        const then = m ? sanLine(m.after, probe.line.pv)[0]?.san : undefined;
        const pay = m ? payoff(m.after, probe.line, move.side, m.captured) : '';
        if (m && then) return `${line} The natural ${m.san} runs into ${then}${pay ? `, which ${pay}` : ''}. ${replySan && replySan !== m.san ? `${them} should play ${replySan}.` : ''}`.trim();
      }
      return `${line} ${own ? `${sentence(own)} ` : ''}${replySan ? `${replySan} is the answer.` : ''}`.trim();
    }
    case 'miss':
      return [`${them} had slipped, and the chance went by.`, better].filter(Boolean).join(' ');
    default: {
      if (i.drawn) return ['This lets the game end in a draw.', better].filter(Boolean).join(' ');
      return [problem, better].filter(Boolean).join(' ') || sentence(`This gives up part of ${me}'s position`);
    }
  }
}
