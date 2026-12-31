/** A made-up hand that writes moves, for the tests of the score sheet. */
import type { Ink } from '../src/core/sheet.ts';

/** Pen strokes of every sign, on a field one wide and one high. */
const PEN: Record<string, string[]> = {
  K: ['0,0 0,1;.8,0 0,.55 .8,1'], Q: ['.5,0 .1,.2 0,.5 .15,.85 .5,1 .85,.85 1,.5 .9,.2 .5,0;.6,.7 1,1.05', '.5,0 .1,.2 0,.45 .15,.75 .5,.85 .85,.75 1,.45 .9,.15 .5,0;.55,.65 .95,1.1'],
  R: ['0,1 0,0 .6,.02 .8,.25 .6,.5 0,.52;.35,.52 .85,1'], B: ['0,0 0,1;0,0 .55,.03 .7,.22 .55,.45 0,.48;.4,.48 .75,.6 .8,.8 .6,.97 0,1'], N: ['0,1 0,0 .8,1 .8,0', '0,1 .1,0 .6,1 .8,0'],
  a: ['.7,.1 .3,0 0,.35 .05,.8 .35,1 .7,.7 .7,.05;.7,.6 .85,1', '.05,.15 .4,0 .7,.2 .7,1;.7,.45 .2,.5 0,.75 .2,1 .7,.8'], b: ['0,0 0,1;0,.65 .3,.45 .6,.6 .65,.8 .4,1 0,.95'], c: ['.7,.15 .4,0 .05,.3 .05,.7 .35,1 .7,.85'],
  d: ['.65,0 .65,1;.65,.6 .35,.45 .03,.65 .05,.9 .3,1 .65,.85', '.6,.6 .3,.45 0,.65 .05,.9 .3,1 .6,.8 .7,0'], e: ['.05,.5 .7,.45 .6,.1 .35,0 .05,.3 .05,.7 .35,1 .7,.85'], f: ['.65,.05 .4,0 .25,.2 .25,1;0,.42 .55,.42', '.7,.1 .5,0 .35,.15 .2,1;0,.45 .6,.4'],
  g: ['.65,.1 .3,0 0,.2 .1,.5 .4,.55 .65,.35;.65,.02 .65,.8 .4,1 .05,.9'], h: ['0,0 0,1;0,.6 .3,.42 .55,.55 .55,1'],
  1: ['.2,0 .2,1', '0,.25 .3,0 .3,1', '0,.25 .3,0 .3,1;0,1 .6,1'], 2: ['.02,.2 .3,0 .6,.15 .6,.4 0,1 .7,1'], 3: ['.05,.1 .4,0 .6,.2 .3,.45 .65,.7 .4,1 0,.9', '0,0 .6,0 .25,.4 .6,.6 .55,.9 0,1'], 4: ['.55,1 .55,0 0,.65 .75,.65', '.05,0 0,.5 .6,.5;.55,.1 .5,1'],
  5: ['.65,0 .1,0 .05,.45 .45,.4 .65,.7 .4,1 0,.92'], 6: ['.55,0 .15,.35 0,.7 .25,1 .6,.8 .45,.5 .05,.65'], 7: ['0,0 .7,0 .25,1', '0,0 .7,0 .25,1;.15,.5 .65,.5'], 8: ['.55,.15 .3,0 .05,.2 .55,.7 .35,1 .05,.8 .55,.2', '.35,0 .1,.2 .35,.45 .6,.2 .35,0;.35,.45 0,.75 .35,1 .7,.75 .35,.45'],
  x: ['0,0 .8,1;.8,0 0,1'], O: ['.45,0 .1,.2 0,.55 .15,.9 .45,1 .8,.85 .9,.5 .8,.15 .45,0'], '=': ['0,0 .8,0;0,.4 .8,.4'],
};
/** How high a sign stands beside a capital, and where its top is. */
const SIZE: Record<string, [number, number]> = { a: [0.62, 0.38], c: [0.6, 0.4], e: [0.6, 0.4], g: [0.9, 0.4], x: [0.6, 0.4], '=': [0.3, 0.45] };


/** Draws a line of the pen. */
export function stroke(ink: Ink, path: [number, number][], thick: number) {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2)), r = thick / 2;
    for (let k = 0; k <= n; k++) {
      const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n;
      for (let yy = Math.floor(y - r); yy <= y + r; yy++) for (let xx = Math.floor(x - r); xx <= x + r; xx++) if (xx >= 0 && yy >= 0 && xx < ink.w && yy < ink.h && Math.hypot(xx - x, yy - y) <= r + 0.3) ink.on[yy * ink.w + xx] = 1;
    }
  }
}
export function draw(ink: Ink, sign: string, at: number, top: number, tall: number, how: { form?: number; slant?: number; wide?: number; thick?: number; shake?: () => number } = {}): number {
  const forms = PEN[sign], [h, y0] = SIZE[sign] ?? [1, 0], { slant = 0, wide = 0.75, thick = 3, shake = () => 0 } = how; let right = at;
  for (const part of forms[(how.form ?? 0) % forms.length].split(';')) {
    const path = part.split(' ').map((p) => { const [x, y] = p.split(',').map(Number), yy = y * h + y0; const px = at + (x * wide + (1 - yy) * slant) * tall + shake(); right = Math.max(right, px); return [px, top + yy * tall + shake()] as [number, number]; });
    stroke(ink, path, thick);
  }
  return right;
}

