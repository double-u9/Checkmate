'use client';
/** A 1080 x 1350 poster of the game, drawn on a canvas. */
import type { GameReview } from '@/core/types';
import { RATINGS } from '@/core/types';
import { numbered } from '@/core/explain';
import { badgeSvg, pieceSvg, RATING_LABEL } from '@/ui/art';
import { whiteShare } from '@/ui/Eval';
import type { Game } from './games';

const load = (svg: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.onload = () => ok(i); i.onerror = no;
  i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
const RED = '#D0102B', INK = '#0B0B0C', PAPER = '#F3EFE8';

export async function drawCard(game: Game, review: GameReview, ply: number): Promise<Blob> {
  await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily;
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d')!;
  const text = (s: string, px: number, py: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', max?: number, stretch = 'expanded') => {
    x.font = `${weight} ${size}px ${family}`;
    if ('fontStretch' in x) (x as unknown as { fontStretch: string }).fontStretch = stretch;
    x.fillStyle = color; x.textAlign = align;
    x.fillText(s, px, py, max);
  };
  x.fillStyle = INK; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = RED; x.beginPath(); x.moveTo(1080, 0); x.lineTo(1080, 980); x.lineTo(250, 0); x.fill();

  // The moment on show: the open one if it is worth it, otherwise the best of the game.
  const chosen = review.moves[ply - 1];
  const rank = ['brilliant', 'great', 'tricky', 'best'];
  const star = chosen && rank.includes(chosen.rating) ? chosen
    : [...review.moves].sort((a, b) => (rank.indexOf(a.rating) + 9) % 9 - (rank.indexOf(b.rating) + 9) % 9)[0];
  const flip = star.side === 'b';

  text('CHECKMATE', 60, 112, 64, 850, PAPER);
  text([game.event, game.date].filter(Boolean).join(', '), 60, 156, 27, 500, PAPER, 'left', 620, 'normal');

  const S = 90, bx = 60, by = 200;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    x.fillStyle = (r + f) % 2 ? '#C3122C' : PAPER; x.fillRect(bx + f * S, by + r * S, S, S);
  }
  const at = (sq: string) => { const f = sq.charCodeAt(0) - 97, r = 8 - Number(sq[1]); return flip ? [bx + (7 - f) * S, by + (7 - r) * S] : [bx + f * S, by + r * S]; };
  x.fillStyle = 'rgba(11,11,12,.30)'; for (const s of [star.from, star.to]) x.fillRect(...(at(s) as [number, number]), S, S);
  x.lineWidth = 8; x.strokeStyle = INK; x.strokeRect(bx, by, S * 8, S * 8);
  const rows = star.after.split(' ')[0].split('/');
  const art = new Map<string, HTMLImageElement>();
  for (const ch of new Set(rows.join('').replace(/\d/g, ''))) art.set(ch, await load(pieceSvg(ch, 180)));
  rows.forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { const [px, py] = at('abcdefgh'[f] + (8 - r)); x.drawImage(art.get(ch)!, px, py, S, S); f++; } } });
  const [sx, sy] = at(star.to);
  x.drawImage(await load(badgeSvg(star.rating, 200)), Math.min(sx + S * 0.52, 1080 - 100), sy - S * 0.42, 84, 84);

  // Rating column beside the board.
  let y = 250;
  for (const r of RATINGS) {
    const total = review.white.counts[r] + review.black.counts[r];
    if (!total) continue;
    x.drawImage(await load(badgeSvg(r, 80)), 822, y - 30, 42, 42);
    text(String(total), 1020, y + 3, 32, 800, PAPER, 'right');
    text(RATING_LABEL[r], 876, y + 1, 22, 600, PAPER, 'left', 100, 'normal');
    y += 56;
  }

  text(`${RATING_LABEL[star.rating]}: ${numbered(star.before, [star.san])}`, 60, 990, 44, 800, PAPER, 'left', 960);
  const line = (name: string, acc: number, py: number, dark: boolean) => {
    x.fillStyle = dark ? '#1A1A1D' : PAPER; x.fillRect(60, py, 960, 92);
    text(name, 88, py + 60, 38, 700, dark ? PAPER : INK, 'left', 660);
    text(acc.toFixed(1), 992, py + 63, 50, 850, dark ? PAPER : RED, 'right');
  };
  line(game.white, review.white.accuracy, 1024, false);
  line(game.black, review.black.accuracy, 1124, true);

  const n = review.moves.length, gy = 1240, gh = 70;
  const v = [50, ...review.moves.map((m) => whiteShare(m.evalAfter, m.side === 'w' ? 'b' : 'w'))];
  x.fillStyle = '#1A1A1D'; x.fillRect(60, gy, 960, gh);
  x.fillStyle = PAPER; x.beginPath(); x.moveTo(60, gy + gh);
  v.forEach((s, i) => x.lineTo(60 + (i / n) * 960, gy + gh - (s / 100) * gh)); x.lineTo(1020, gy + gh); x.fill();
  x.fillStyle = RED; x.fillRect(60 + (star.ply / n) * 960 - 3, gy - 8, 6, gh + 16);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
