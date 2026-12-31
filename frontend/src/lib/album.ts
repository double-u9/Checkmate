'use client';
/** Positions read from pictures, with a small copy of each picture. All of it stays in this browser. */
import type { Picture } from './scan';

export interface Page { id: string; at: number; squares: string[]; doubt: number[]; turn: 'w' | 'b'; castling: string; flipped: boolean; thumb: string }
const KEY = 'checkmate.album.v1', MOST = 40;
export function album(): Page[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Page[]; } catch { return []; } }
function store(all: Page[]): boolean { try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, MOST))); return true; } catch { return false; } }
export const dropPage = (id: string) => store(album().filter((p) => p.id !== id));
export const addPage = (p: Omit<Page, 'id' | 'at'>) => { const where = p.squares.join(','); const all = album().filter((q) => q.squares.join(',') !== where); return store([{ ...p, id: Math.random().toString(36).slice(2, 10), at: Date.now() }, ...all]); };

export async function thumbOf(pic: Picture): Promise<string> {
  const bmp = await createImageBitmap(pic.blob ?? await (await fetch(pic.url)).blob()), k = 200 / Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
  c.width = c.height = 200; c.getContext('2d')!.drawImage(bmp, (200 - bmp.width * k) / 2, (200 - bmp.height * k) / 2, bmp.width * k, bmp.height * k); bmp.close();
  return c.toDataURL('image/jpeg', 0.7);
}
/** A picture that another app on the phone shared with this one. It is taken once. */
export async function sharedPictures(): Promise<File[]> {
  try {
    const c = await caches.open('checkmate.shared'), keys = await c.keys(), out: File[] = [];
    for (const k of keys) { const r = await c.match(k); if (r) out.push(new File([await r.blob()], 'shared')); await c.delete(k); }
    return out;
  } catch { return []; }
}
