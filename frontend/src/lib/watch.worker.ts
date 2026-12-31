/** Finds the board in one picture, away from the screen so that nothing stops moving. */
import { readBoard } from '@/core/still';
import { seek, snap, type View } from '@/core/watch';
import type { Corners } from '@/core/vision';
self.onmessage = ({ data }: MessageEvent<{ rgba: ArrayBuffer; w: number; h: number; fen: string | null; near?: View; read?: { corners: Corners; turn?: number } }>) => {
  const px = new Uint8ClampedArray(data.rgba);
  self.postMessage(data.read ? readBoard(px, data.w, data.h, data.read.corners, data.read.turn) : data.near ? snap(px, data.w, data.h, data.near, data.fen ?? undefined) : seek(px, data.w, data.h, data.fen));
};
