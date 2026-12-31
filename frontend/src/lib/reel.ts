'use client';
/** The five shots of a game, painted at 1080 x 1920. One painter serves the screen, the pictures and the video. */
import { frame, landed, recap, type Shot } from '@/core/recap';
import { numbered } from '@/core/explain';
import { RATINGS, type GameReview } from '@/core/types';
import { isArabic, tr } from '@/i18n';
import { badgeSvg, pieceSvg, RATING_LABEL } from '@/ui/art';
import type { Game } from './games';
import { startTape, stopTape } from './sound';

export const W = 1080, H = 1920;
const RED = '#D0102B', DEEP = '#7E0A1C', INK = '#0B0B0C', PAPER = '#F3EFE8', ASH = '#B9B2A8';
const load = (svg: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; });
const ease = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;

export interface Reel { shots: Shot[]; total: number; startOf: (i: number) => number; at: (ms: number) => { i: number; ms: number }; paint: (x: CanvasRenderingContext2D, ms: number) => void }

export async function makeReel(game: Game, review: GameReview): Promise<Reel> {
  const ar = isArabic(), family = getComputedStyle(document.body).fontFamily;
  await Promise.all([500, 700, 850].map((w) => document.fonts.load(`${w} 60px ${family}`, ar ? 'لعبة' : 'Game').catch(() => undefined)));
  await document.fonts.ready;
  const art = new Map<string, HTMLImageElement>();
  await Promise.all([...[...'kqrbnpKQRBNP'].map(async (c) => art.set(c, await load(pieceSvg(c, 260)))), ...RATINGS.map(async (r) => art.set(r, await load(badgeSvg(r, 240))))]);

  const shots = recap(review), moves = review.moves, n = moves.length;
  const starts = shots.map((_, i) => shots.slice(0, i).reduce((a, s) => a + s.ms, 0)), total = starts[starts.length - 1] + shots[shots.length - 1].ms;
  const flip = game.result === '0-1';
  const at = (ms: number) => { let i = starts.length - 1; while (i > 0 && ms < starts[i]) i--; return { i, ms: ms - starts[i] }; };
  const S = 120, bx = 60, by = 560;
  const cell = (sq: string): [number, number] => { const f = sq.charCodeAt(0) - 97, r = 8 - Number(sq[1]); return flip ? [bx + (7 - f) * S, by + (7 - r) * S] : [bx + f * S, by + r * S]; };

  const paint = (x: CanvasRenderingContext2D, ms: number) => {
    const { i, ms: u } = at(Math.min(ms, total - 1)), shot = shots[i];
    const set = (size: number, weight: number, stretch = 'expanded') => { x.font = `${weight} ${size}px ${family}`; if ('fontStretch' in x) (x as unknown as { fontStretch: string }).fontStretch = ar ? 'normal' : stretch; };
    /** Text from the side where reading starts. `y` is the base line. */
    const say = (s: string, y: number, size: number, weight: number, color: string, o: { center?: boolean; ltr?: boolean; pad?: number; stretch?: string } = {}) => {
      set(size, weight, o.stretch); x.fillStyle = color; x.direction = ar && !o.ltr ? 'rtl' : 'ltr';
      const pad = o.pad ?? 60, px = o.center ? W / 2 : ar ? W - pad : pad;
      x.textAlign = o.center ? 'center' : ar ? 'right' : 'left';
      let fit = size; while (x.measureText(s).width > W - pad - (o.pad ? 100 : 60) && fit > 24) { fit -= 2; set(fit, weight, o.stretch); }
      x.fillText(s, px, y);
    };
    const wrap = (s: string, y: number, size: number, most: number, color: string) => {
      set(size, 500, 'normal'); const lines = ['']; let cut = false;
      for (const w of s.split(' ')) { const last = lines.length - 1, next = lines[last] ? `${lines[last]} ${w}` : w; if (x.measureText(next).width <= W - 120) lines[last] = next; else if (lines.length < most) lines.push(w); else { cut = true; break; } }
      if (cut) lines[most - 1] += '…';
      lines.forEach((l, k) => say(l, y + k * size * 1.36, size, 500, color, { stretch: 'normal' }));
    };
    const wedge = (color: string, lean: number, down: number) => { x.fillStyle = color; x.beginPath(); x.moveTo(ar ? 0 : W, 0); x.lineTo(ar ? 0 : W, down); x.lineTo(ar ? lean : W - lean, 0); x.fill(); };
    const board = (ply: number, slide = 1, badge = 0) => {
      const fen = ply ? moves[ply - 1].after : moves[0].before, m = moves[ply - 1];
      x.fillStyle = INK; x.fillRect(bx - 10, by - 10, S * 8 + 20, S * 8 + 20);
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { x.fillStyle = (r + f) % 2 ? '#C3122C' : PAPER; x.fillRect(bx + f * S, by + r * S, S, S); }
      if (m) { x.fillStyle = 'rgba(11,11,12,.30)'; for (const s of [m.from, m.to]) x.fillRect(...cell(s), S, S); }
      let moving: (() => void) | undefined;
      fen.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const c of row) { if (/\d/.test(c)) { f += +c; continue; } const sq = 'abcdefgh'[f] + (8 - r), [px, py] = cell(sq); f++;
        if (m && sq === m.to && slide < 1) { const [ox, oy] = cell(m.from), k = ease(slide); moving = () => x.drawImage(art.get(c)!, ox + (px - ox) * k, oy + (py - oy) * k - Math.sin(k * Math.PI) * 14, S, S); } else x.drawImage(art.get(c)!, px, py, S, S); } });
      moving?.();
      if (m && badge > 0) { const [px, py] = cell(m.to), z = 104 * (1 + (1 - ease(badge)) * 1.6); x.globalAlpha = Math.min(1, badge * 2); x.drawImage(art.get(m.rating)!, Math.min(px + S * 0.86, W - 56) - z / 2, Math.max(py + S * 0.1, by) - z / 2, z, z); x.globalAlpha = 1; }
    };
    const rise = (delay: number, draw: () => void) => { const k = ease((u - delay) / 450); if (k <= 0) return; x.save(); x.globalAlpha = k; x.translate(0, (1 - k) * 50); draw(); x.restore(); };

    x.globalAlpha = 1; x.fillStyle = INK; x.fillRect(0, 0, W, H);
    if (shot.kind === 'cover') {
      // Never quite empty, because the first frame becomes the picture of the video in a phone's gallery.
      const k = 0.5 + 0.5 * ease(u / 700);
      x.fillStyle = RED; x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, 1120 * k); x.lineTo(0, 860 * k); x.fill();
      const king = (c: string, px: number, py: number, turn: number, z: number) => { x.save(); x.translate(px, py); x.rotate(turn); x.drawImage(art.get(c)!, -z / 2, -z / 2, z, z); x.restore(); };
      const won = game.result === '1-0' ? 'K' : game.result === '0-1' ? 'k' : '', a = won === 'k' ? 'k' : 'K', b = a === 'K' ? 'k' : 'K';
      king(b, 760 + (1 - k) * 500, 780, won ? ease((u - 900) / 700) * 1.25 : 0, 430); king(a, 370 - (1 - k) * 700, 640, 0, 620);
      rise(400, () => say(game.white, 1260, 92, 850, PAPER));
      rise(600, () => say(tr('against'), 1335, 46, 500, ASH, { stretch: 'normal' }));
      rise(800, () => say(game.black, 1435, 92, 850, PAPER));
      rise(1100, () => say([game.event && tr(game.event), game.date].filter(Boolean).join(ar ? '، ' : ', ') || tr('The story of the game'), 1530, 42, 500, ASH, { stretch: 'normal' }));
    } else if (shot.kind === 'end') {
      const win = game.result === '1-0' ? 'w' : game.result === '0-1' ? 'b' : '', k = ease(u / 600);
      x.fillStyle = win ? RED : '#1A1A1D'; x.beginPath(); x.moveTo(0, H); x.lineTo(W, H); x.lineTo(W, H - 1240 * k); x.lineTo(0, H - 980 * k); x.fill();
      const mate = moves[n - 1].san.endsWith('#');
      rise(150, () => say(tr(mate ? 'Checkmate' : win ? (win === 'w' ? 'White won' : 'Black won') : game.result === '*' ? 'Unfinished' : 'A draw'), 330, 120, 850, PAPER));
      rise(350, () => say(tr(`After ${Math.ceil(n / 2)} moves`), 410, 46, 500, ASH, { stretch: 'normal' }));
      ([['w', game.white, review.white], ['b', game.black, review.black]] as const).forEach(([side, name, sum], row) => rise(600 + row * 250, () => {
        const y = 520 + row * 500, dark = side === 'b';
        x.fillStyle = dark ? INK : PAPER; x.fillRect(60, y, 960, 440); x.fillStyle = win === side ? RED : ASH; x.fillRect(ar ? 1004 : 60, y, 16, 440);
        const ink = dark ? PAPER : INK;
        x.drawImage(art.get(dark ? 'k' : 'K')!, ar ? 850 : 90, y + 28, 130, 130);
        say(name, y + 118, 56, 800, ink, { pad: 240 });
        say(sum.accuracy.toFixed(1), y + 300, 128, 850, dark ? PAPER : RED, { pad: 104, ltr: true });
        say(tr('accuracy'), y + 370, 40, 500, dark ? ASH : '#5B554D', { pad: 104, stretch: 'normal' });
        const show = (['brilliant', 'great', 'best', 'mistake', 'miss', 'blunder'] as const).filter((r) => sum.counts[r]).slice(0, 4);
        show.forEach((r, j) => { const px = ar ? 520 - j * 130 : 560 + j * 116; x.drawImage(art.get(r)!, px - 42, y + 212, 84, 84); set(48, 800); x.fillStyle = ink; x.direction = 'ltr'; x.textAlign = 'center'; x.fillText(String(sum.counts[r]), px, y + 356); });
      }));
    } else {
      const { ply, slide } = frame(shot, u), done = u - landed(shot), m = moves[shot.to - 1];
      const dark = shot.kind === 'turn';
      wedge(dark ? '#1F1F23' : shot.kind === 'bright' ? RED : DEEP, 860 * ease(u / 500), 1500 * ease(u / 500));
      const head = shot.kind === 'opening' ? 'How it began' : shot.kind === 'bright' ? 'The brightest move' : 'The moment it turned';
      rise(100, () => say(tr(head), 290, 48, 700, PAPER, { stretch: 'normal' }));
      board(ply, slide, shot.kind === 'opening' ? 0 : (done - 120) / 260);
      if (shot.kind === 'opening') {
        const o = review.opening; rise(300, () => say(o ? o.name : tr('Their own way'), 390, 74, 850, PAPER, { ltr: !!o }));
        if (ply) say(numbered(moves[ply - 1].before, [moves[ply - 1].san]), 1640, 64, 800, PAPER, { ltr: true });
      } else if (done > 0) {
        const k = ease(done / 400); x.save(); x.globalAlpha = k;
        x.drawImage(art.get(m.rating)!, ar ? W - 60 - 96 : 60, 340, 96, 96);
        say(RATING_LABEL[m.rating], 420, 92, 850, PAPER, { pad: 180, ltr: true });
        say(`${numbered(m.before, [m.san])}   ${m.side === 'w' ? game.white : game.black}`, 500, 42, 700, PAPER, { ltr: true, stretch: 'normal' });
        wrap(tr(m.explanation), 1620, 44, 3, PAPER); x.restore();
      }
    }
    // Clear of the strips at the top and bottom that story apps cover.
    set(34, 850); x.fillStyle = PAPER; x.direction = 'ltr'; x.textAlign = ar ? 'right' : 'left'; x.fillText('CHECKMATE', ar ? W - 60 : 60, 180);
    // A red blade sweeps from one shot into the next.
    const cut = 240, near = u < cut && i > 0 ? u / cut : -1;
    if (near >= 0) { const p = ease(near) * (W + 900); x.fillStyle = RED; x.beginPath(); x.moveTo(p - 500, 0); x.lineTo(W + 900, 0); x.lineTo(W + 900, H); x.lineTo(p - 900, H); x.fill(); }
  };
  return { shots, total, startOf: (i) => starts[i], at, paint };
}

export const stillOf = (r: Reel, i: number) => r.startOf(i) + r.shots[i].ms - 60;
export function picture(r: Reel, i: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = W; c.height = H; r.paint(c.getContext('2d')!, stillOf(r, i));
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}

const KINDS = ['video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const videoKind = () => (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? undefined : KINDS.find((k) => MediaRecorder.isTypeSupported(k)));

/** Films the reel in real time on this device. `onTime` moves the picture on the screen along with it. */
export async function film(r: Reel, onTime: (ms: number) => void, stop: AbortSignal): Promise<Blob> {
  const kind = videoKind(); if (!kind) throw new Error('This browser cannot make videos.');
  const c = document.createElement('canvas'); c.width = 720; c.height = 1280;
  const x = c.getContext('2d')!; x.scale(720 / W, 720 / W); r.paint(x, 0);
  const stream = c.captureStream(30), tape = startTape(); if (tape) stream.addTrack(tape);
  const rec = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 5_000_000 }), parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const over = new Promise<void>((ok, no) => { rec.onstop = () => ok(); rec.onerror = () => no(new Error('The video could not be made in this browser.')); });
  let ms = 0, last = performance.now(), id = 0;
  // A page in the background gets no frames, so the camera waits with it.
  const hide = () => { if (rec.state === 'inactive') return; if (document.hidden) rec.pause(); else { last = performance.now(); rec.resume(); } };
  document.addEventListener('visibilitychange', hide);
  const end = () => { if (rec.state !== 'inactive') rec.stop(); };
  stop.addEventListener('abort', end);
  rec.start(1000);
  const step = (now: number) => {
    if (rec.state === 'inactive') return;
    if (!document.hidden) { ms += Math.min(100, now - last); last = now; r.paint(x, ms); onTime(ms); }
    if (ms >= r.total + 150) end(); else id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  try { await over; } finally { cancelAnimationFrame(id); document.removeEventListener('visibilitychange', hide); stop.removeEventListener('abort', end); stopTape(); stream.getTracks().forEach((t) => t.stop()); }
  if (stop.aborted) throw new DOMException('stopped', 'AbortError');
  return new Blob(parts, { type: kind.split(';')[0] });
}
