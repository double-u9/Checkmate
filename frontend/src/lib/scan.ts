import type { Corners, Reading } from '@/core/vision';
import { BASE_PATH } from './engine';

export interface Scan { corners: Corners; score: number; reading: Reading }
export interface Picture { url: string; w: number; h: number; rgba: Uint8ClampedArray }

export async function loadPicture(file: Blob): Promise<Picture> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('This file is not a picture this browser can open. Try a JPG, PNG or a screenshot.'); });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  if (Math.min(w, h) < 80) throw new Error('This picture is too small to read.');
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be read.'))), 'image/jpeg', 0.9));
  return { url: URL.createObjectURL(blob), w, h, rgba: ctx.getImageData(0, 0, w, h).data };
}

/** One worker for one picture. The picture never leaves the device. */
export class Scanner {
  private worker = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' });
  private n = 0;
  private waiting = new Map<number, { ok: (s: Scan) => void; no: (e: Error) => void }>();
  constructor() {
    this.worker.onmessage = ({ data }) => { const w = this.waiting.get(data.id); this.waiting.delete(data.id); if (data.error) w?.no(new Error(data.error)); else w?.ok(data); };
    this.worker.onerror = () => { this.waiting.forEach((w) => w.no(new Error('The reader stopped. Try the picture again.'))); this.waiting.clear(); };
  }
  read(p: Picture | null, corners?: Corners): Promise<Scan> {
    const id = ++this.n;
    return new Promise((ok, no) => {
      this.waiting.set(id, { ok, no });
      const picture = p && { rgba: p.rgba.slice().buffer, w: p.w, h: p.h };
      this.worker.postMessage({ id, net: `${location.origin}${BASE_PATH}/data/squares.bin`, picture, corners }, picture ? [picture.rgba] : []);
    });
  }
  close() { this.worker.terminate(); }
}
