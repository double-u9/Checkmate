/** Checkmate's own pieces and rating badges, drawn for this project as plain SVG strings,
 *  so that the board, the share card and the photo-reader training all use one source. */
import type { Rating } from '../core/types.ts';

const BASE = 'M22 90V82l7-6h42l7 6v8z';
const SHAPE: Record<string, { body: string; line: string }> = {
  p: { body: 'M50 20a13 13 0 0 1 9 22.400L58 48h6v6h-5l6 22H35l6-22h-5v-6h6l-1-5.600A13 13 0 0 1 50 20z', line: 'M37 54h26' },
  r: { body: 'M26 16h12v9h7v-9h10v9h7v-9h12v23l-8 7v24l5 6H29l5-6V46l-8-7z', line: 'M34 46h32M34 68h32' },
  n: { body: 'M33 76l3-15 14-13-7-2-11 9-12-5 3-14 15-13 3-13 11 9c16 3 25 17 25 36l-5 21z', line: 'M58 28c9 5 13 14 13 27' },
  b: { body: 'M50 9l5 8c9 8 13 16 13 24 0 7-4 12-9 15h5v6h-5l5 14H36l5-14h-5v-6h5c-5-3-9-8-9-15 0-8 4-16 13-24z', line: 'M53 41l10-14M37 59h26' },
  q: { body: 'M33 76l1-9-15-37 16 13 3-25 12 21 12-21 3 25 16-13-15 37 1 9z', line: 'M34 67h32' },
  k: { body: 'M46 8h8v7h7v8h-7v9c5-5 11-7 17-6 9 2 13 11 9 21L67 68v8H33v-8L20 47c-4-10 0-19 9-21 6-1 12 1 17 6v-9h-7v-8h7z', line: 'M33 68h34M50 38v20' },
};
const DOTS: Record<string, string> = {
  q: '<circle cx="19" cy="28" r="5.500"/><circle cx="38" cy="16" r="5.500"/><circle cx="62" cy="16" r="5.500"/><circle cx="81" cy="28" r="5.500"/>',
};
const EYE = '<circle cx="42" cy="34" r="3.200" ';

/** Hard diagonal cut that gives every piece its lit and shaded side. */
export const PIECE_DEFS =
  '<linearGradient id="cm-w" gradientUnits="userSpaceOnUse" x1="38" y1="26" x2="66" y2="40"><stop offset=".5" stop-color="#FBF8F2"/><stop offset=".5" stop-color="#D8D1C6"/></linearGradient>'
  + '<linearGradient id="cm-b" gradientUnits="userSpaceOnUse" x1="38" y1="26" x2="66" y2="40"><stop offset=".5" stop-color="#2B2B30"/><stop offset=".5" stop-color="#121214"/></linearGradient>';

/** Inner markup of a piece in a 100 x 100 box. `code` is a FEN letter. */
/** A set of your own: other colours, pieces that you drew, or pictures. */
export interface Drawn { body: string[]; line: string[]; base: boolean }
export interface PieceArt { wf: string; wl: string; bf: string; bl: string; drawn: Record<string, Drawn>; pictures: Record<string, string> }
let own: PieceArt | null = null;
/** Eyes and a smile, for the smallest players. */
let faces = false;
export const setFaces = (on: boolean) => { faces = on; };
const FACE: Record<string, [number, number, number]> = { p: [50, 34, 0.8], r: [50, 57, 1], n: [47, 37, 0.8], b: [49, 42, 0.8], q: [50, 58, 0.95], k: [50, 53, 1] };
export function faceMarkup(k: string): string {
  const [x, y, s] = FACE[k];
  const eye = (dx: number) => `<circle cx="${dx}" cy="0" r="6.500" fill="#fff" stroke="#0B0B0C" stroke-width="2"/><circle cx="${dx + 1}" cy="1" r="3.200" fill="#0B0B0C"/><circle cx="${dx + 2.200}" cy="-.4" r="1.100" fill="#fff"/>`;
  return `<g class="face" transform="translate(${x} ${y}) scale(${s})">${eye(-7.500)}${eye(7.500)}<path d="M-6 9.500q6 6.500 12 0z" fill="#D0102B" stroke="#0B0B0C" stroke-width="1.800" stroke-linejoin="round"/></g>`;
}
export const setPieceArt = (a: PieceArt | null) => { own = a; };
export function ownMarkup(a: PieceArt, code: string): string {
  const k = code.toLowerCase(), white = code !== k, d = a.drawn[k], s = SHAPE[k];
  if (!s) return '';
  if (a.pictures[code]) return `<image href="${a.pictures[code]}" x="4" y="4" width="92" height="92"/>`;
  const fill = white ? a.wf : a.bf, edge = white ? a.wl : a.bl;
  return `<g fill="${fill}" stroke="${edge}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">`
    + (d ? `${d.body.map((p) => `<path d="${p}"/>`).join('')}${d.base ? `<path d="${BASE}"/>` : ''}${d.line.map((p) => `<path d="${p}" fill="none"/>`).join('')}</g>`
      : `<path d="${s.body}"/>${DOTS[k] ?? ''}<path d="${BASE}"/><path d="${s.line}" fill="none" stroke-width="3.200"/></g>${k === 'n' ? `${EYE}fill="${edge}"/>` : ''}`);
}
export function pieceMarkup(code: string): string {
  const k = code.toLowerCase();
  return faces && SHAPE[k] && !own?.pictures[code] && !own?.drawn[k] ? plain(code) + faceMarkup(k) : plain(code);
}
function plain(code: string): string {
  if (own) return ownMarkup(own, code);
  const k = code.toLowerCase(), white = code !== k;
  const s = SHAPE[k];
  if (!s) return '';
  const fill = white ? 'url(#cm-w)' : 'url(#cm-b)';
  const edge = white ? '#0B0B0C' : '#F6F2EB', w = white ? 4.500 : 3;
  const detail = white ? '#0B0B0C' : '#F6F2EB';
  return `<g fill="${fill}" stroke="${edge}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round">`
    + `<path d="${s.body}"/>${DOTS[k] ?? ''}<path d="${BASE}"/>`
    + `<path d="${s.line}" fill="none" stroke="${detail}" stroke-width="${white ? 3.500 : 2.800}"/></g>`
    + (k === 'n' ? `${EYE}fill="${detail}"/>` : '');
}

export function pieceSvg(code: string, size = 100): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}"><defs>${PIECE_DEFS}</defs>${pieceMarkup(code)}</svg>`;
}

/** A piece as one flat shape in the colour of the text around it, for the navigation. */
export const markMarkup = (k: string) => `<g fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"><path d="${SHAPE[k].body}"/>${DOTS[k] ?? ''}<path d="${BASE}"/></g>`;

const RED = '#D0102B', INK = '#0B0B0C', PAPER = '#F6F2EB';
const bang = (x: number, c: string) => `<path d="M${x} 25v29" stroke="${c}" stroke-width="11" stroke-linecap="round"/><circle cx="${x}" cy="73" r="6.500" fill="${c}"/>`;
const quest = (x: number, c: string) => `<path d="M${x - 10} 38c0-17 21-17 21-2 0 10-11 10-11 20" fill="none" stroke="${c}" stroke-width="9.500" stroke-linecap="round"/><circle cx="${x}" cy="73" r="6.500" fill="${c}"/>`;
const poly = (n: number, r: number, r2 = r, turn = -90) => Array.from({ length: r2 === r ? n : n * 2 }, (_, i) => {
  const a = ((turn + (360 / (r2 === r ? n : n * 2)) * i) * Math.PI) / 180, q = r2 !== r && i % 2 ? r2 : r;
  return `${(50 + q * Math.cos(a)).toFixed(1)},${(50 + q * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const ring = (shape: string, fill: string, edge: string) => shape.replace('/>', ` fill="${fill}" stroke="${edge}" stroke-width="6" stroke-linejoin="round"/>`);
const CIRCLE = '<circle cx="50" cy="50" r="44"/>';

/** Each rating has its own outline as well as its own sign, so none relies on colour. */
const BADGE: Record<Rating, string> = {
  brilliant: ring(`<polygon points="${poly(14, 48, 39)}"/>`, RED, PAPER) + bang(37, PAPER) + bang(63, PAPER),
  great: ring('<polygon points="50,3 97,50 50,97 3,50"/>', RED, PAPER) + bang(50, PAPER),
  best: ring(CIRCLE, PAPER, INK) + `<polygon points="${poly(5, 31, 13)}" fill="${RED}"/>`,
  excellent: ring(`<polygon points="${poly(6, 47)}"/>`, PAPER, INK) + `<path d="M28 44l12 12 24-26M34 64l8 8 30-32" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`,
  good: ring(CIRCLE, PAPER, INK) + `<path d="M29 52l15 15 28-33" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  book: ring('<rect x="7" y="7" width="86" height="86" rx="4"/>', PAPER, INK) + `<path d="M50 32c-8-6-17-7-26-6v43c9-1 18 0 26 6 8-6 17-7 26-6V26c-9-1-18 0-26 6zM50 32v43" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>`,
  forced: ring('<rect x="7" y="7" width="86" height="86" rx="4"/>', INK, PAPER) + `<path d="M24 50h46M52 30l21 20-21 20" fill="none" stroke="${PAPER}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`,
  tricky: ring('<polygon points="50,3 97,50 50,97 3,50"/>', INK, PAPER) + `<path d="M50 6.500L93.500 50 50 93.500z" fill="${RED}"/>` + `<g transform="translate(9 9) scale(.82)">${bang(35, PAPER)}${quest(65, PAPER)}</g>`,
  inaccuracy: ring(CIRCLE, '#55524E', PAPER) + `<g transform="translate(5 5) scale(.9)">${quest(37, PAPER)}${bang(66, PAPER)}</g>`,
  mistake: ring('<polygon points="4,12 96,12 50,94"/>', INK, PAPER) + `<g transform="translate(17 9) scale(.66)">${quest(50, PAPER)}</g>`,
  miss: ring(CIRCLE, INK, PAPER) + `<path d="M32 32l36 36M68 32L32 68" stroke="${RED}" stroke-width="12" stroke-linecap="round"/>`,
  blunder: ring(`<polygon points="${poly(8, 48, 48, -67.5)}"/>`, INK, RED) + `<g transform="translate(5 5) scale(.9)">${quest(33, PAPER)}${quest(67, PAPER)}</g>`,
};
export const badgeMarkup = (r: Rating) => BADGE[r];
export const badgeSvg = (r: Rating, size = 100) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${BADGE[r]}</svg>`;

export const RATING_LABEL: Record<Rating, string> = {
  brilliant: 'Brilliant', great: 'Great', best: 'Best', excellent: 'Excellent', good: 'Good', book: 'Book',
  forced: 'Forced', tricky: 'Tricky', inaccuracy: 'Inaccuracy', mistake: 'Mistake', miss: 'Miss', blunder: 'Blunder',
};
