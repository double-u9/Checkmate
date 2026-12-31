/** Finds the board in one picture, away from the screen so that nothing stops moving. */
import { seek, snap, type View } from '@/core/watch';
self.onmessage = ({ data }: MessageEvent<{ rgba: ArrayBuffer; w: number; h: number; fen: string; near?: View }>) => {
  const px = new Uint8ClampedArray(data.rgba);
  self.postMessage(data.near ? snap(px, data.w, data.h, data.near, data.fen) : seek(px, data.w, data.h, data.fen));
};
