import { findBoard, loadNet, readSquares, straighten, toReading, toGray, type Corners, type Gray, type Net } from '@/core/vision';

/** Keeps the page smooth: finding a tilted board can take a second or two on a phone. */
let net: Promise<Net> | null = null;
let gray: Gray | null = null;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
self.onmessage = async ({ data }: MessageEvent<{ id: number; net: string; picture?: { rgba: ArrayBuffer; w: number; h: number }; corners?: Corners }>) => {
  const { id, picture } = data;
  try {
    net ??= fetch(data.net).then((r) => { if (!r.ok) throw new Error('The reader did not load. Check your connection and try again.'); return r.arrayBuffer(); }).then(loadNet);
    if (picture) gray = toGray(new Uint8ClampedArray(picture.rgba), picture.w, picture.h);
    const found = data.corners ? { corners: data.corners, score: 1 } : findBoard(gray!);
    post({ id, ...found, reading: toReading(readSquares(await net, straighten(gray!, found.corners))) });
  } catch (e) { net = null; post({ id, error: e instanceof Error ? e.message : 'The picture could not be read.' }); }
};
