'use client';
/** Your player card, 1080 x 1350, drawn on this device. */
import { rankOf, type Mine, type Sum } from '@/core/me';
import { isArabic, tr } from '@/i18n';
import { badgeSvg, pieceSvg } from '@/ui/art';

const load = (svg: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
const RED = '#D0102B', INK = '#0B0B0C', PAPER = '#F3EFE8', ASH = '#B9B2A8';

export async function drawPlayer(o: { name: string; level: number; sum: Sum; badges: number; of: number; top?: Mine }): Promise<Blob> {
  const ar = isArabic(), family = getComputedStyle(document.body).fontFamily, W = 1080, H = 1350, X = (x: number, w = 0) => (ar ? W - x - w : x);
  await Promise.all([500, 700, 850].map((w) => document.fonts.load(`${w} 60px ${family}`, ar ? 'لعبة' : 'Game').catch(() => undefined)));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!, rank = rankOf(o.level);
  const say = (s: string, px: number, y: number, size: number, weight: number, color: string, max = 900, stretch = 'expanded') => {
    let z = size; const set = () => { x.font = `${weight} ${z}px ${family}`; if ('fontStretch' in x) (x as unknown as { fontStretch: string }).fontStretch = ar ? 'normal' : stretch; };
    x.fillStyle = color; x.direction = ar ? 'rtl' : 'ltr'; x.textAlign = ar ? 'right' : 'left'; set(); while (x.measureText(s).width > max && z > 20) { z -= 2; set(); } x.fillText(s, X(px), y);
  };
  x.fillStyle = INK; x.fillRect(0, 0, W, H);
  x.fillStyle = RED; x.beginPath(); x.moveTo(X(1080), 0); x.lineTo(X(1080), 760); x.lineTo(X(330), 0); x.fill();
  x.drawImage(await load(pieceSvg(rank[1], 560)), X(560, 480), 110, 480, 480);
  say('CHECKMATE', 60, 110, 40, 850, PAPER);
  say(tr(rank[0]), 60, 420, 96, 850, PAPER, 500); say(tr(`Level ${o.level}`), 60, 480, 42, 600, PAPER, 480, 'normal');
  say(o.name, 60, 690, 88, 850, PAPER, 960);
  const cells: [string, string][] = [[o.sum.strength ? String(o.sum.strength) : '–', 'plays like'], [o.sum.acc === null ? '–' : o.sum.acc.toFixed(1), 'accuracy'], [(ar ? [o.sum.lost, o.sum.drawn, o.sum.won] : [o.sum.won, o.sum.drawn, o.sum.lost]).join('-'), 'won, drawn, lost'], [`${o.badges}/${o.of}`, 'badges']];
  cells.forEach(([n, t], i) => { const px = 60 + (i % 2) * 485, y = 750 + Math.floor(i / 2) * 170; x.fillStyle = i === 0 ? PAPER : '#1A1A1D'; x.fillRect(X(px, 475), y, 475, 160); say(tr(t), px + 26, y + 136, 30, 500, i === 0 ? '#5B554D' : ASH, 420, 'normal'); x.save(); say(n, px + 26, y + 92, 76, 850, i === 0 ? RED : PAPER, 420); x.restore(); });
  const names = ['Opening', 'Middlegame', 'Endgame'];
  o.sum.phase.forEach((v, i) => { const y = 1120 + i * 46; say(tr(names[i]), 60, y + 24, 28, 600, PAPER, 220, 'normal'); x.fillStyle = '#2A2A2F'; x.fillRect(X(300, 600), y, 600, 28); if (v !== null) { x.fillStyle = i === o.sum.weakest ? RED : PAPER; x.fillRect(X(300, 6 * v), y, 6 * v, 28); say(v.toFixed(0), 925, y + 25, 30, 800, PAPER, 90); } });
  if (o.top) { x.drawImage(await load(badgeSvg(o.top.half.top!.rating, 120)), X(60, 48), 1272, 48, 48); say(`${tr('Best move')}: ${ar ? '\u2066' : ''}${o.top.half.top!.san}${ar ? '\u2069' : ''}`, 124, 1308, 34, 700, PAPER, 800, 'normal'); }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
