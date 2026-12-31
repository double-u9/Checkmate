'use client';
/** The year as one picture, 1080 x 1920, drawn on this device. */
import type { Year } from '@/core/year';
import { isArabic, tr } from '@/i18n';
import { badgeSvg, pieceSvg } from '@/ui/art';
import type { Rating } from '@/core/types';

const load = (svg: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
const RED = '#D0102B', INK = '#0B0B0C', PAPER = '#F3EFE8', ASH = '#B9B2A8';

export async function drawYear(year: number, s: Year): Promise<Blob> {
  const ar = isArabic(), family = getComputedStyle(document.body).fontFamily, W = 1080, H = 1920, X = (x: number, w = 0) => (ar ? W - x - w : x);
  await Promise.all([500, 700, 850].map((w) => document.fonts.load(`${w} 60px ${family}`, ar ? 'لعبة' : 'Game').catch(() => undefined)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!;
  const say = (text: string, px: number, y: number, size: number, weight: number, color: string, max = 900) => {
    let z = size; const set = () => { x.font = `${weight} ${z}px ${family}`; if ('fontStretch' in x) (x as unknown as { fontStretch: string }).fontStretch = weight > 800 && !/[\u0600-\u06ff]/.test(text) ? 'expanded' : 'normal'; };
    x.fillStyle = color; x.direction = /[\u0600-\u06ff]/.test(text) ? 'rtl' : 'ltr'; x.textAlign = ar ? 'right' : 'left'; set(); while (x.measureText(text).width > max && z > 20) { z -= 2; set(); } x.fillText(text, X(px), y);
  };
  x.fillStyle = INK; x.fillRect(0, 0, W, H);
  x.fillStyle = RED; x.beginPath(); x.moveTo(X(1080), 0); x.lineTo(X(1080), 1000); x.lineTo(X(180), 0); x.fill();
  x.drawImage(await load(pieceSvg('K', 600)), X(560, 470), 150, 470, 470);
  say('CHECKMATE', 60, 110, 40, 850, PAPER); say(tr('Your chess year'), 60, 300, 56, 700, PAPER, 480); say(String(year), 60, 480, 190, 850, PAPER, 560);
  say(String(s.sum.games), 60, 800, 170, 850, PAPER, 500); say(tr(s.sum.games === 1 ? 'game' : 'games'), 60, 860, 44, 600, PAPER, 400);
  const most = Math.max(...s.months, 1); s.months.forEach((n, i) => { const h = Math.max(6, (n / most) * 190); x.fillStyle = n === most ? RED : PAPER; x.fillRect(X(60 + i * 81, 66), 1160 - h, 66, h); });
  const cells: [string, string][] = [[(ar ? [s.sum.lost, s.sum.drawn, s.sum.won] : [s.sum.won, s.sum.drawn, s.sum.lost]).join('-'), 'won, drawn, lost'], [s.sum.acc === null ? '–' : s.sum.acc.toFixed(1), 'accuracy']];
  cells.forEach(([n, t], i) => { x.fillStyle = i ? '#1A1A1D' : PAPER; x.fillRect(X(60 + i * 485, 475), 1210, 475, 170); say(n, 86 + i * 485, 1300, 76, 850, i ? PAPER : INK, 420); say(tr(t), 86 + i * 485, 1350, 32, 500, i ? ASH : '#5B554D', 420); });
  let y = 1470;
  if (s.opening) { say(tr('Your opening was the'), 60, y, 32, 500, ASH); say(s.opening[0], 60, y + 66, 60, 850, PAPER, 960); y += 160; }
  const shown = (['brilliant', 'great', 'best', 'blunder'] as Rating[]).filter((r) => s.counts[r]);
  for (const [i, r] of shown.entries()) { x.drawImage(await load(badgeSvg(r, 160)), X(60 + i * 240, 72), y - 20, 72, 72); say(String(s.counts[r]), 150 + i * 240, y + 36, 54, 850, PAPER, 130); }
  y += 130;
  if (s.sum.top) say(`${tr('The move of your year')}: ${ar ? '\u2066' : ''}${s.sum.top.half.top!.san}${ar ? '\u2069' : ''}`, 60, y, 44, 700, PAPER, 960);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
