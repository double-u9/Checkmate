/** The Red Tower: ten floors, ten opponents, each with a way of playing and a tongue of their own. */
import { Chess } from 'chess.js';
import { exchange, idx, other, parseBoard } from './board.ts';
import type { EngineLine, GameMove, Side } from './types.ts';
import { winOf } from './winprob.ts';

export type Style = 'plain' | 'reckless' | 'timid' | 'artist';
export interface Foe {
  id: string; name: string; title: string; piece: string;
  /** What the story says before the game, and the rule of the floor. */
  tale: string; rule: string;
  skill: number; ms: number; slip: number; style: Style;
  fen?: string; side: Side;
  /** Moves of yours to last. Without it, the floor wants a win. */
  last?: number;
  hello: string; takes: string; checks: string; hurt: string; musing: string; beaten: string; wins: string;
}
const NO_QUEEN = (side: Side) => (side === 'w' ? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1' : 'rnb1kbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

export const TOWER: Foe[] = [
  {
    id: 'dov', name: 'Dov', title: 'The doorkeeper', piece: 'p', skill: 0, ms: 40, slip: 0.5, style: 'plain', side: 'w',
    tale: 'The Red Tower has ten floors and one king. Nobody has climbed it in a hundred years. At the door sits Dov, who has not been awake for most of them.',
    rule: 'Checkmate him to open the door.',
    hello: 'Hm? A visitor. Mind the step.', takes: 'Is this one mine now? Nice.', checks: 'Check. I think. Is it?', hurt: 'I was using that.', musing: 'Do not hurry. I never do.',
    beaten: 'Go on up. And do not wake the others.', wins: 'I won? I won! Come back, do that again.',
  },
  {
    id: 'mira', name: 'Mira', title: 'The one who hides', piece: 'n', skill: 0, ms: 60, slip: 0.3, style: 'timid', side: 'b',
    tale: 'Mira guards the first stair from behind a curtain. She will not come to you. You will have to go and get her.',
    rule: 'Checkmate her. She plays White.',
    hello: 'Please stay on your half.', takes: 'Sorry. It was too close to me.', checks: 'Check! Now I will go back to my corner.', hurt: 'I knew I should have kept it at home.', musing: 'It is safe here. It is safe here.',
    beaten: 'You came all this way for me? Nobody ever does.', wins: 'You ran at me until you fell. They all do.',
  },
  {
    id: 'rust', name: 'Rust', title: 'The one who charges', piece: 'b', skill: 2, ms: 80, slip: 0.18, style: 'reckless', side: 'w',
    tale: 'You hear Rust before you see him. He has never defended a square in his life, and he is very proud of it.',
    rule: 'Checkmate him. Take what he throws at you.',
    hello: 'Defend? I do not know that word!', takes: 'Ha! Another one for the wall!', checks: 'Check! Run, little king!', hurt: 'Keep it. I have more.', musing: 'Forward is the only way there is.',
    beaten: 'What a fight! Same time tomorrow?', wins: 'You blinked. I never blink.',
  },
  {
    id: 'crown', name: 'Selma', title: 'The thief of crowns', piece: 'q', skill: 0, ms: 40, slip: 0.5, style: 'plain', side: 'w', fen: NO_QUEEN('w'),
    tale: 'On the fourth floor your queen is gone before you sit down. Selma has her behind her back and smiles.',
    rule: 'Win without your queen.',
    hello: 'Looking for someone? She is quite comfortable here.', takes: 'I collect these, you know.', checks: 'Check. Your king looks lonely.', hurt: 'Now who is the thief?', musing: 'You keep looking at the empty square.',
    beaten: 'Fine. Take her back. You did not even need her.', wins: 'A king without a queen. So sad. So quiet.',
  },
  {
    id: 'cold', name: 'Odd', title: 'The king of the empty room', piece: 'k', skill: 20, ms: 250, slip: 0, style: 'plain', side: 'w', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    tale: 'A cold room, almost bare. Odd has nothing left but himself, and he can walk in circles for ever. Fifty moves without a mate, and the door stays shut.',
    rule: 'Mate a lone king with your rook and king.',
    hello: 'Everyone gets lost in here.', takes: 'Your rook! How careless.', checks: 'I cannot give check. I can only walk.', hurt: 'There was nothing left to take.', musing: 'Which way was the wall again?',
    beaten: 'So there was a way out. I had stopped looking.', wins: 'Stay. It is quiet here.',
  },
  {
    id: 'vela', name: 'Vela', title: 'The painter', piece: 'n', skill: 4, ms: 120, slip: 0.1, style: 'artist', side: 'b',
    tale: 'Vela does not care much about winning. She gives her pieces away for a beautiful picture, and once in a while the picture is a mate.',
    rule: 'Checkmate her. Look twice at every gift.',
    hello: 'Sit still. The light is good.', takes: 'A small red accent, here.', checks: 'Check. Do you see the line?', hurt: 'It looked better on that square anyway.', musing: 'A little more shadow on your side, I think.',
    beaten: 'Oh, that is good. May I sign it with your name?', wins: 'I call this one: too late.',
  },
  {
    id: 'siege', name: 'Bram', title: 'The siege master', piece: 'r', skill: 12, ms: 300, slip: 0, style: 'plain', side: 'b', last: 25,
    tale: 'Bram does not lose, so do not try to beat him. The lift to the next floor is slow. Stay alive until it comes.',
    rule: 'Last for 25 moves. You do not have to win.',
    hello: 'I have time. Do you have walls?', takes: 'One stone less.', checks: 'Check. The gate shakes.', hurt: 'You hit back. Good. I was getting bored.', musing: 'Every wall has a last day.',
    beaten: 'The lift is here. Nobody has ever made me wait this long.', wins: 'And there is the last day.',
  },
  {
    id: 'twin', name: 'Echo', title: 'The mirror', piece: 'b', skill: 5, ms: 150, slip: 0.05, style: 'plain', side: 'w',
    tale: 'A room of mirrors. Echo sits where you sit and plays what you could have played. No tricks this time, and no excuses either.',
    rule: 'Checkmate her in a fair game.',
    hello: 'You look like me. Shall we find out who is real?', takes: 'You would have taken it too.', checks: 'Check. You saw that coming.', hurt: 'That is what I was going to do.', musing: 'I know what you want to play.',
    beaten: 'Then it was you, the real one.', wins: 'You lost to yourself. It happens to everyone.',
  },
  {
    id: 'general', name: 'Kesra', title: 'The general', piece: 'r', skill: 8, ms: 250, slip: 0, style: 'reckless', side: 'b',
    tale: 'One floor below the king stands Kesra, who has read about every opponent you beat on the way up. He took notes.',
    rule: 'Checkmate him.',
    hello: 'I have studied you. Begin.', takes: 'As planned.', checks: 'Check. Page four of the plan.', hurt: 'That was not in the notes.', musing: 'You slow down when you are afraid.',
    beaten: 'I will have to write a new book. The door is open.', wins: 'Exactly as I wrote it.',
  },
  {
    id: 'king', name: 'Azar', title: 'The Red King', piece: 'k', skill: 20, ms: 700, slip: 0, style: 'plain', side: 'b', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR w KQkq - 0 1',
    tale: 'The top of the tower. Azar plays perfectly, and he knows it. He puts his own queen on the window sill. "To keep it interesting," he says.',
    rule: 'Checkmate the Red King. He plays at full strength, without his queen.',
    hello: 'A hundred years. Sit down.', takes: 'You will not miss it for long.', checks: 'Check. Kneel, if you like.', hurt: 'Interesting.', musing: 'I gave you a queen. What have you done with her?',
    beaten: 'The tower is yours. Paint it any colour you want.', wins: 'With one hand on the window sill.',
  },
];

/** What the opponent plays, out of the engine's lines. A style bends the choice only as far as the position allows. */
export function choose(fen: string, best: string, lines: EngineLine[], foe: Pick<Foe, 'style' | 'slip'>, random: () => number): string {
  const safe = lines.filter((l) => l.pv[0] && (l.mate === undefined || l.mate > 0));
  if (safe.length < 2 || safe[0].mate) return best;
  if (random() < foe.slip) return safe[1 + Math.floor(random() * (safe.length - 1))].pv[0];
  if (foe.style === 'plain') return best;
  const top = winOf(safe[0]), side = fen.split(' ')[1] as Side, b = parseBoard(fen);
  const taste = (uci: string) => {
    const g = new Chess(fen), m = g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const step = (Number(m.to[1]) - Number(m.from[1])) * (side === 'w' ? 1 : -1), check = m.san.includes('+');
    if (foe.style === 'reckless') return (check ? 3 : 0) + (m.captured ? 2 : 0) + (step > 0 ? 1 : step < 0 ? -2 : 0);
    if (foe.style === 'timid') return (m.san.startsWith('O') ? 3 : 0) + (m.captured || check ? -1 : 0) + (step <= 0 ? 2 : step === 1 ? 1 : 0);
    const given = exchange(parseBoard(m.after), idx(m.to), other(side)) - (m.captured ? exchange(b, idx(m.to), side) : 0);
    return (given >= 2 ? 4 : 0) + (check ? 1 : 0) + (m.piece === 'n' ? 1 : 0);
  };
  const near = safe.filter((l) => top - winOf(l) <= (foe.style === 'timid' ? 9 : 13));
  return near.map((l, i) => ({ uci: l.pv[0], like: taste(l.pv[0]) - i * 0.3 })).sort((x, y) => y.like - x.like)[0].uci;
}

/** What the opponent says at this point of the game. */
export function says(foe: Foe, moves: Pick<GameMove, 'side' | 'san' | 'captured'>[], outcome?: 'win' | 'loss' | 'draw'): string {
  if (outcome) return outcome === 'win' ? foe.beaten : foe.wins;
  if (moves.length < 2) return foe.hello;
  const back = [...moves].reverse(), theirs = back.find((m) => m.side !== foe.side)!, mine = back.find((m) => m.side === foe.side);
  if (theirs.san.includes('+')) return foe.checks;
  if (theirs.captured && theirs.captured !== 'p') return foe.takes;
  if (mine?.captured && mine.captured !== 'p') return foe.hurt;
  return moves.length < 5 ? foe.hello : foe.musing;
}

/** One star for getting through, one for doing it without help, one for playing it well. */
export const stars = (helped: boolean, accuracy: number | undefined) => 1 + (helped ? 0 : 1) + ((accuracy ?? 0) >= 80 ? 1 : 0);
/** The highest floor that is open. */
export const reached = (won: Record<string, number>) => { const i = TOWER.findIndex((f) => !won[f.id]); return i < 0 ? TOWER.length - 1 : i; };
