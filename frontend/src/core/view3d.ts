/** The camera of the solid board. The squares are laid down by CSS and the pieces are drawn over them, so both use these numbers. */
export const CAM = (() => {
  const angle = 38, d = 2, sin = Math.sin((angle * Math.PI) / 180), cos = Math.cos((angle * Math.PI) / 180);
  const s = (d / (d + 0.5 * sin)) * 0.985;
  return { angle, d, sin, cos, s, t: 0.02 };
})();
/** From the board (u right, v toward the viewer, h up; the board is 1 wide and centred on 0) to the picture, also 1 wide and centred on 0. */
export function project(u: number, v: number, h = 0): { x: number; y: number; k: number } {
  const { d, sin, cos, s, t } = CAM, k = d / (d - s * (v * sin + h * cos));
  return { x: s * u * k, y: (s * (v * cos - h * sin) + t) * k, k };
}
/** Where on the board a point of the picture lies. */
export function ground(x: number, y: number): { u: number; v: number } {
  const { d, sin, cos, s, t } = CAM, v = (d * (y - t)) / (s * (d * cos + y * sin));
  return { u: (x * (d - s * v * sin)) / (d * s), v };
}
/** The same camera, for the squares. */
export const CSS_CAMERA = `perspective(${CAM.d * 100}cqi) translateY(${CAM.t * 100}cqi) rotateX(${CAM.angle}deg) scale(${CAM.s})`;
/** How tall each piece stands, in squares. */
export const TALL: Record<string, number> = { p: 0.86, r: 0.96, n: 1.08, b: 1.19, q: 1.26, k: 1.5 };

/** The piece under a finger: tall ones cover the square behind them, and the one in front wins. */
export function under(x: number, y: number, men: { u: number; v: number; code: string }[]): number {
  let best = -1, near = -9;
  men.forEach((m, i) => {
    const low = project(m.u, m.v + 0.03), top = project(m.u, m.v, TALL[m.code.toLowerCase()] * 0.125), wide = 0.034 * low.k;
    if (y <= low.y && y >= top.y && Math.abs(x - low.x) < wide && m.v > near) { best = i; near = m.v; }
  });
  return best;
}
