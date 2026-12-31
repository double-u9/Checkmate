'use client';
/** Three more things to make of a game: a moving picture of five moves, a sticker, and a sheet for the wall. */
import { makeGif, type Still } from '@/core/gif';
import { numbered } from '@/core/explain';
import { RATINGS, type GameReview, type ReviewedMove } from '@/core/types';
import { isArabic, tr } from '@/i18n';
import { badgeSvg, pieceSvg, RATING_LABEL } from '@/ui/art';
import { whiteShare } from '@/ui/Eval';
import type { Game } from './games';

const RED = '#D0102B', INK = '#0B0B0C', PAPER = '#F3EFE8', ASH = '#6D675F';
const load = (svg: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));

async function kit(w: number, h: number) {
  const family = getComputedStyle(document.body).fontFamily, ar = isArabic();
  await Promise.all([500, 700, 850].map((n) => document.fonts.load(`${n} 60px ${family}`, ar ? 'لعبة' : 'Game').catch(() => undefined)));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const men = new Map<string, HTMLImageElement>();
  await Promise.all([...'kqrbnpKQRBNP'].map(async (k) => men.set(k, await load(pieceSvg(k, 400)))));
  const text = (s: string, px: number, py: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', max?: number) => {
    x.direction = /[\u0600-\u06ff]/.test(s) ? 'rtl' : 'ltr';
    let fit = size; const set = () => { x.font = `${weight} ${fit}px ${family}`; if ('fontStretch' in x) (x as unknown as { fontStretch: string }).fontStretch = weight > 600 ? 'expanded' : 'normal'; };
    set(); while (max && x.measureText(s).width > max && fit > 10) { fit -= 1; set(); }
    x.fillStyle = color; x.textAlign = align; x.fillText(s, px, py);
  };
  const board = (fen: string, bx: number, by: number, S: number, flip: boolean, move?: { from: string; to: string }, slide = 1) => {
    const cell = (sq: string): [number, number] => { const f = sq.charCodeAt(0) - 97, r = 8 - Number(sq[1]); return flip ? [bx + (7 - f) * S, by + (7 - r) * S] : [bx + f * S, by + r * S]; };
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? '#C3122C' : PAPER; x.fillRect(bx + f * S, by + r * S, S, S); }
    if (move) { x.fillStyle = 'rgba(11,11,12,.30)'; for (const s of [move.from, move.to]) x.fillRect(...cell(s), S, S); }
    let top: (() => void) | undefined;
    fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const k of row) { if (/\d/.test(k)) { f += +k; continue; } const sq = 'abcdefgh'[f++] + (8 - r), [px, py] = cell(sq);
      if (move && sq === move.to && slide < 1) { const [ox, oy] = cell(move.from); top = () => x.drawImage(men.get(k)!, ox + (px - ox) * slide, oy + (py - oy) * slide, S, S); } else x.drawImage(men.get(k)!, px, py, S, S); } });
    top?.();
    return cell;
  };
  return { c, x, men, text, board, ar };
}

/** The five moves that end at this one. */
export const lastFive = (moves: ReviewedMove[], ply: number) => moves.slice(Math.max(0, ply - 5), Math.max(ply, Math.min(5, moves.length)));

export async function drawGif(review: GameReview, ply: number, flip: boolean): Promise<Blob> {
  const W = 480, FOOT = 56, { c, x, text, board } = await kit(W, W + FOOT);
  const moves = lastFive(review.moves, ply), badges = new Map<string, HTMLImageElement>();
  for (const m of moves) if (!badges.has(m.rating)) badges.set(m.rating, await load(badgeSvg(m.rating, 120)));
  const stills: Still[] = [], shoot = (ms: number) => stills.push({ rgba: x.getImageData(0, 0, W, W + FOOT).data, ms });
  const foot = (m?: ReviewedMove) => {
    x.fillStyle = INK; x.fillRect(0, W, W, FOOT); x.fillStyle = RED; x.fillRect(0, W, W, 4);
    if (m) { x.drawImage(badges.get(m.rating)!, 12, W + 14, 32, 32); text(numbered(m.before, [m.san]), 56, W + 39, 24, 800, PAPER); }
    text('CHECKMATE', W - 14, W + 38, 17, 850, m ? '#8d877e' : PAPER, 'right');
  };
  board(moves[0].before, 0, 0, W / 8, flip); foot(); shoot(700);
  for (const m of moves) {
    for (const t of [0.12, 0.36, 0.62, 0.84, 0.96]) { board(m.after, 0, 0, W / 8, flip, m, t); foot(); shoot(40); }
    const cell = board(m.after, 0, 0, W / 8, flip, m), [px, py] = cell(m.to); foot(m);
    x.drawImage(badges.get(m.rating)!, Math.min(px + 38, W - 32), Math.max(py - 8, 0), 32, 32);
    shoot(m === moves[moves.length - 1] ? 2400 : 900);
  }
  void c;
  return new Blob([makeGif(W, W + FOOT, stills)], { type: 'image/gif' });
}

/** A sticker with a clear background: the piece, its rating and the move. */
export async function drawSticker(m: ReviewedMove): Promise<Blob> {
  const Z = 512, { c, x, men, text } = await kit(Z, Z), piece = m.after.split(' ')[0] && pieceAt(m.after, m.to), badge = await load(badgeSvg(m.rating, 400));
  const shapes = () => {
    x.save(); x.translate(256, 380); x.rotate(-0.07); x.fillStyle = m.rating === 'blunder' || m.rating === 'mistake' || m.rating === 'miss' ? INK : RED; x.fillRect(-222, -46, 444, 108);
    text(RATING_LABEL[m.rating], 0, 18, 62, 850, '#fff', 'center', 410); text(m.san, 0, 50, 27, 750, 'rgba(255,255,255,.86)', 'center', 380); x.restore();
    x.drawImage(men.get(piece)!, 96, 18, 320, 320); x.drawImage(badge, 312, 26, 124, 124);
  };
  shapes();
  // The white edge that stickers have: the shape itself, painted white all around it.
  const cut = document.createElement('canvas'); cut.width = cut.height = Z; const k = cut.getContext('2d')!;
  k.drawImage(c, 0, 0); k.globalCompositeOperation = 'source-in'; k.fillStyle = '#fff'; k.fillRect(0, 0, Z, Z);
  x.clearRect(0, 0, Z, Z); for (let a = 0; a < 40; a++) x.drawImage(cut, Math.cos((a / 20) * Math.PI) * 11, Math.sin((a / 20) * Math.PI) * 11);
  shapes();
  return blobOf(c);
}
function pieceAt(fen: string, sq: string): string {
  let f = 0; for (const k of fen.split(' ')[0].split('/')[8 - Number(sq[1])]) { if (/\d/.test(k)) f += +k; else if (f++ === sq.charCodeAt(0) - 97) return k; }
  return 'P';
}

/** An A4 sheet at 300 dots an inch: the last position, every move, and the way the game went. */
export async function drawPrint(game: Game, review: GameReview): Promise<Blob> {
  const W = 2480, H = 3508, M = 170, { c, x, text, board, ar } = await kit(W, H), moves = review.moves, n = moves.length;
  const end = moves[n - 1], flip = game.result === '0-1', from = ar ? W - M : M, to = ar ? M : W - M, side: CanvasTextAlign = ar ? 'right' : 'left', other: CanvasTextAlign = ar ? 'left' : 'right';
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
  x.fillStyle = RED; x.beginPath(); if (ar) { x.moveTo(0, 0); x.lineTo(0, 1500); x.lineTo(1500, 0); } else { x.moveTo(W, 0); x.lineTo(W, 1500); x.lineTo(W - 1500, 0); } x.fill();
  text(tr(game.white), from, 380, 170, 850, INK, side, 1380); text(tr(game.black), from, 580, 170, 850, INK, side, 1380);
  text([game.event && tr(game.event), game.date, game.result === '*' ? '' : `\u2066${game.result.replace('1/2-1/2', '½–½').replace('-', '–')}\u2069`].filter(Boolean).join(ar ? '، ' : ', '), from, 690, 58, 500, ASH, side, 1300);
  const S = 200, bx = (W - S * 8) / 2, by = 800;
  x.fillStyle = INK; x.fillRect(bx - 26, by - 26, S * 8 + 52, S * 8 + 52);
  const cell = board(end.after, bx, by, S, flip, end), [px, py] = cell(end.to);
  x.drawImage(await load(badgeSvg(end.rating, 300)), Math.min(px + S * 0.6, bx + S * 8 - 90), Math.max(py - 50, by - 40), 130, 130);
  // The course of the game.
  const gy = 2500, gh = 150, v = [50, ...moves.map((m) => whiteShare(m.evalAfter, m.side === 'w' ? 'b' : 'w'))];
  x.fillStyle = INK; x.fillRect(M, gy, W - 2 * M, gh); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(M, gy + gh); v.forEach((s, i) => x.lineTo(M + (i / n) * (W - 2 * M), gy + gh - (s / 100) * gh)); x.lineTo(W - M, gy + gh); x.fill();
  x.strokeStyle = INK; x.lineWidth = 6; x.strokeRect(M, gy, W - 2 * M, gh);
  // All the moves, in as many columns as they need.
  const rows = Math.ceil(n / 2), cols = rows <= 36 ? 4 : rows <= 70 ? 5 : 7, per = Math.ceil(rows / cols), lh = Math.min(84, 560 / per), cw = (W - 2 * M) / cols, start = new Map<number, ReviewedMove[]>();
  moves.forEach((m, i) => { const r = Math.floor((i + (moves[0].side === 'b' ? 1 : 0)) / 2); start.set(r, [...(start.get(r) ?? []), m]); });
  for (const [r, ms] of start) {
    const cx = M + Math.floor(r / per) * cw, cy = 2745 + (r % per) * lh, z = lh * 0.68;
    text(`${ms[0].before.split(' ')[5]}.`, cx + cw * 0.15, cy, z, 500, ASH, 'right');
    ms.forEach((m) => { const hot = ['brilliant', 'great', 'blunder'].includes(m.rating); text(m.san + (m.rating === 'brilliant' ? '!!' : m.rating === 'great' ? '!' : m.rating === 'blunder' ? '??' : ''), cx + cw * (m.side === 'w' ? 0.19 : 0.59), cy, z, hot ? 850 : 600, hot ? RED : INK, 'left', cw * 0.38); });
  }
  let bx2 = from; const step = ar ? -1 : 1;
  for (const r of RATINGS) { const k = review.white.counts[r] + review.black.counts[r]; if (!k || !['brilliant', 'great', 'best', 'mistake', 'blunder'].includes(r)) continue; x.drawImage(await load(badgeSvg(r, 160)), ar ? bx2 - 64 : bx2, 3355, 64, 64); text(String(k), bx2 + step * 82, 3404, 48, 800, INK, side); bx2 += step * 175; }
  text('CHECKMATE', to, 3408, 56, 850, RED, other);
  return blobOf(c);
}
