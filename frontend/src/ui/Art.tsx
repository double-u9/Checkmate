import type { CSSProperties } from 'react';
import { Piece } from './Badge';

/* Small pictures that say what a line is about. None of them is read out: the words beside them say it. */

/** A corner of a board. Each row is a string, a dot is an empty square. `on` are the squares that matter, `hit` are the ones that are under attack. */
export function Patch({ rows, on = '', hit = '' }: { rows: string[]; on?: string; hit?: string }) {
  const has = (s: string, r: number, c: number) => s.split(' ').includes(`${r}${c}`) || undefined;
  return <span className="patch" style={{ '--n': rows[0].length } as CSSProperties} aria-hidden>{rows.flatMap((row, r) => [...row].map((c, k) => (
    <i key={`${r}${k}`} data-dark={(r + k) % 2 || undefined} data-on={has(on, r, k)} data-hit={has(hit, r, k)}>{c !== '.' && <Piece code={c} />}</i>)))}</span>;
}

/** Where a piece can go from the middle of five by five squares. */
const LINES = [[0, 1], [0, -1], [1, 0], [-1, 0]], SLANTS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const far = (ways: number[][]) => ways.flatMap(([r, c]) => [`${2 + r}${2 + c}`, `${2 + 2 * r}${2 + 2 * c}`]);
const WAYS: Record<string, string[]> = {
  r: far(LINES), b: far(SLANTS), q: far([...LINES, ...SLANTS]), k: [...LINES, ...SLANTS].map(([r, c]) => `${2 + r}${2 + c}`),
  n: [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]].map(([r, c]) => `${2 + r}${2 + c}`), p: ['12', '02'],
};
export const Moves = ({ of }: { of: string }) => <Patch rows={['.....', '.....', `..${of.toUpperCase()}..`, '.....', '.....']} on={WAYS[of].join(' ')} hit={of === 'p' ? '11 13' : ''} />;

/** What a lesson is about, on four by four squares. */
const SCENES: Record<string, [rows: string, on?: string, hit?: string]> = {
  taking: ['.p../..../..../.R..', '11 21', '01'], safe: ['..p./.r../..../.Q..', '21', '11'], save: ['...b/..../.R../....', '12', '21'], worth: ['..p./q.../..../..B.', '21', '10'],
  check: ['...k/..../..../B...', '21 12', '03'], out: ['..r./..../..K./....', '12', '22'], mate: ['.k../.Q../.K../....', '', '01'], stalemate: ['k.../..Q./..../..K.', '01 10 11'],
  castle: ['..../..../.PPP/.RK.', '32'], passant: ['..../..../.Pp./....', '12', '22'], fork: ['k.r./..../.N../....', '', '00 02'], ladder: ['R..k/.R../..../....', '01 02', '03'], opening: ['..n./.p../..P./.N..', '', ''],
};
export const Scene = ({ id }: { id: string }) => { const [rows, on, hit] = SCENES[id] ?? SCENES.opening; return <Patch rows={rows.split('/')} on={on} hit={hit} />; };

/** A chess clock with three minutes on it. */
export const Clock = ({ text }: { text: string }) => (
  <svg className="clock" viewBox="0 0 120 120" aria-hidden>
    <circle cx="60" cy="60" r="54" className="clock-face" />
    <path d="M60 60V12a48 48 0 0 1 48 48z" className="clock-left" />
    {Array.from({ length: 12 }, (_, i) => <path key={i} d={i % 3 ? 'M60 13v5' : 'M60 12v10'} transform={`rotate(${i * 30} 60 60)`} className="clock-tick" />)}
    <path d="M60 60V22" className="clock-hand" /><circle cx="60" cy="60" r="5" className="clock-pin" />
    <text x="60" y="92" textAnchor="middle">{text}</text>
  </svg>
);

/** How far it is to the next level, around the piece that you are. */
export const Ring = ({ part, piece, n }: { part: number; piece: string; n: number }) => (
  <span className="ring" aria-hidden>
    <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="52" pathLength={100} strokeDasharray={`${Math.max(3, part * 100)} 100`} transform="rotate(-90 60 60)" /></svg>
    <Piece code={piece} /><b>{n}</b>
  </span>
);

/** The tower from outside: the floors that you climbed have their light on. */
export const Floors = ({ pieces, lit }: { pieces: string[]; lit: number }) => (
  <span className="floors" aria-hidden>{pieces.map((p, i) => <i key={i} data-lit={i < lit || undefined} data-here={i === lit || undefined}><Piece code={i <= lit ? p : p.toUpperCase()} /></i>).reverse()}</span>
);

/** The way a game went, as the graph of a review draws it. */
export const Wave = () => <svg className="wave" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden><path d="M0 80V42C22 40 30 30 50 34S78 50 96 44 118 12 138 16 160 60 176 62 192 66 200 66V80z" /><path d="M0 42C22 40 30 30 50 34S78 50 96 44 118 12 138 16 160 60 176 62 192 66 200 66" /></svg>;
