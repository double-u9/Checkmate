import { Piece } from '@/ui/Badge';

/** A small still picture of a position. */
export function MiniBoard({ fen, flipped }: { fen: string; flipped?: boolean }) {
  const squares = fen.split(' ')[0].split('/').flatMap((row) => [...row].flatMap((c) => (/\d/.test(c) ? Array<string>(Number(c)).fill('') : [c])));
  if (flipped) squares.reverse();
  return <span className="mini-board" aria-hidden>{squares.map((c, i) => <i key={i} data-dark={(Math.floor(i / 8) + i) % 2 || undefined}>{c && <Piece code={c} />}</i>)}</span>;
}
