'use client';
/** The set of pieces that you designed. It stays in this browser and goes into its backup file. */
import { useSyncExternalStore } from 'react';
import { setPieceArt, type Drawn, type PieceArt } from '@/ui/art';

export interface OwnSet extends PieceArt { on: boolean }
export const OURS: OwnSet = { on: false, wf: '#f6f2eb', wl: '#0b0b0c', bf: '#1b1b1f', bl: '#f6f2eb', drawn: {}, pictures: {} };
const KEY = 'checkmate.pieces.v1', COLOUR = /^#[0-9a-f]{6}$/i, PATH = /^M[\dLz .]{3,4000}$/, PICTURE = /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/;
/** What comes out of storage may come out of a file from someone else, and it is drawn as markup, so only known shapes pass. */
export function cleanSet(v: unknown): OwnSet {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<OwnSet>, colour = (k: 'wf' | 'wl' | 'bf' | 'bl') => (typeof s[k] === 'string' && COLOUR.test(s[k]!) ? s[k]! : OURS[k]);
  const drawn: Record<string, Drawn> = {}, pictures: Record<string, string> = {}, paths = (x: unknown) => (Array.isArray(x) ? x.filter((p): p is string => typeof p === 'string' && PATH.test(p)).slice(0, 40) : []);
  for (const k of 'pnbrqk') { const d = s.drawn?.[k]; if (d) { const c = { body: paths(d.body), line: paths(d.line), base: d.base === true }; if (c.body.length + c.line.length) drawn[k] = c; } }
  for (const k of 'pnbrqkPNBRQK') { const p = s.pictures?.[k]; if (typeof p === 'string' && PICTURE.test(p)) pictures[k] = p; }
  return { on: s.on === true, wf: colour('wf'), wl: colour('wl'), bf: colour('bf'), bl: colour('bl'), drawn, pictures };
}
let now: OwnSet | null = null;
const subs = new Set<() => void>();
function read(): OwnSet {
  if (!now) { try { now = cleanSet(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { now = OURS; } setPieceArt(now.on ? now : null); }
  return now;
}
export function savePieces(patch: Partial<OwnSet>): boolean {
  now = cleanSet({ ...read(), ...patch }); setPieceArt(now.on ? now : null);
  let ok = true; try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { ok = false; }
  subs.forEach((f) => f()); return ok;
}
export const usePieces = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, read, () => OURS);

/** A picture of a piece, made small and square, with its transparent edge cut away. */
export async function pieceFromFile(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode().catch(() => { throw new Error('This file is not a picture this browser can open. Try a JPG, PNG or a screenshot.'); });
    const N = 400, c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true })!; c.width = c.height = N;
    const w = img.naturalWidth || N, h = img.naturalHeight || N, k = N / Math.max(w, h); ctx.drawImage(img, (N - w * k) / 2, (N - h * k) / 2, w * k, h * k);
    const a = ctx.getImageData(0, 0, N, N).data; let x0 = N, y0 = N, x1 = 0, y1 = 0;
    for (let i = 3, p = 0; i < a.length; i += 4, p++) if (a[i] > 12) { const x = p % N, y = (p / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 <= x0 || y1 <= y0) throw new Error('This picture is empty.');
    const s = Math.max(x1 - x0, y1 - y0) + 1, o = document.createElement('canvas'); o.width = o.height = 192;
    const q = o.getContext('2d')!; q.imageSmoothingQuality = 'high';
    // It stands on the floor of the square, like every other piece.
    q.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, ((s - (x1 - x0)) / 2 / s) * 192, ((s - (y1 - y0 + 1)) / s) * 192, ((x1 - x0 + 1) / s) * 192, ((y1 - y0 + 1) / s) * 192);
    return o.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
