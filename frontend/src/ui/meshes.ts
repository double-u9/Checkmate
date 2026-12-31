/** The solid pieces, turned and cut by numbers. One unit is one square. */
type V = [number, number, number];
class Soup {
  tri: V[] = []; dark: number[] = [];
  add(a: V, b: V, c: V, dark = 0) { this.tri.push(a, b, c); this.dark.push(dark, dark, dark); }
  quad(a: V, b: V, c: V, d: V, dark = 0) { this.add(a, b, c, dark); this.add(a, c, d, dark); }
  /** A profile of radius and height, turned round the middle. */
  lathe(p: [number, number][], n = 28) {
    const at = ([r, y]: [number, number], i: number): V => [r * Math.cos((i / n) * 2 * Math.PI), y, r * Math.sin((i / n) * 2 * Math.PI)];
    for (let k = 1; k < p.length; k++) for (let i = 0; i < n; i++) {
      const a = at(p[k - 1], i), b = at(p[k - 1], i + 1), c = at(p[k], i + 1), d = at(p[k], i);
      if (p[k - 1][0]) this.add(a, c, b); if (p[k][0]) this.add(a, d, c);
    }
  }
  ball([x, y, z]: V, r: number, n = 14, dark = 0) {
    const at = (i: number, j: number): V => { const t = (j / 8) * Math.PI, a = (i / n) * 2 * Math.PI; return [x + r * Math.sin(t) * Math.cos(a), y - r * Math.cos(t), z + r * Math.sin(t) * Math.sin(a)]; };
    for (let j = 0; j < 8; j++) for (let i = 0; i < n; i++) { if (j) this.add(at(i, j), at(i + 1, j + 1), at(i + 1, j), dark); if (j < 7) this.add(at(i, j), at(i, j + 1), at(i + 1, j + 1), dark); }
  }
  box([x, y, z]: V, [w, h, d]: V) {
    const c = (i: number): V => [x + (i & 1 ? w : -w), y + (i & 2 ? h : -h), z + (i & 4 ? d : -d)];
    for (const [a, b, e, f] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [2, 6, 7, 3], [0, 1, 5, 4]]) this.quad(c(a), c(b), c(e), c(f));
  }
}
const FOOT: [number, number][] = [[0.36, 0], [0.36, 0.06], [0.33, 0.1], [0.34, 0.13], [0.31, 0.16], [0.25, 0.2]];
/** Cuts a flat outline into triangles, ear by ear. */
export function ears(p: [number, number][]): [number, number, number][] {
  const cross = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const left = p.map((_, i) => i), out: [number, number, number][] = [];
  for (let guard = 0; left.length > 3 && guard < 500; guard++) for (let i = 0; i < left.length; i++) {
    const [a, b, c] = [left[(i + left.length - 1) % left.length], left[i], left[(i + 1) % left.length]];
    if (cross(p[a], p[b], p[c]) <= 0) continue;
    if (left.some((q) => q !== a && q !== b && q !== c && cross(p[a], p[b], p[q]) >= 0 && cross(p[b], p[c], p[q]) >= 0 && cross(p[c], p[a], p[q]) >= 0)) continue;
    out.push([a, b, c]); left.splice(i, 1); break;
  }
  out.push([left[0], left[1], left[2]]); return out;
}
/** The head of the knight, looking along x. Counter-clockwise. */
const HORSE: [number, number][] = [[-0.23, 0.2], [0.21, 0.2], [0.14, 0.33], [0.06, 0.45], [0.07, 0.55], [0.17, 0.555], [0.25, 0.5], [0.335, 0.53], [0.36, 0.62], [0.29, 0.74], [0.2, 0.86], [0.12, 0.95], [0.08, 1.08], [0, 0.98], [-0.12, 0.93], [-0.22, 0.8], [-0.28, 0.62], [-0.28, 0.42]];
function horse(s: Soup) {
  const cx = -0.02, cy = 0.6, layers = [[-0.15, 0.66], [-0.135, 0.86], [-0.09, 0.97], [0, 1], [0.09, 0.97], [0.135, 0.86], [0.15, 0.66]];
  // The neck stays wide where it meets the foot.
  const ring = layers.map(([z, k]) => HORSE.map(([x, y]): V => [cx + (x - cx) * k, y < 0.21 ? 0.19 : cy + (y - cy) * (0.4 + 0.6 * k), z * (y < 0.4 ? 1.25 : y > 0.95 ? 0.75 : 1)]));
  for (let l = 1; l < ring.length; l++) for (let i = 0; i < HORSE.length; i++) { const j = (i + 1) % HORSE.length; s.quad(ring[l - 1][i], ring[l - 1][j], ring[l][j], ring[l][i]); }
  for (const [a, b, c] of ears(HORSE)) { const f = ring[ring.length - 1], g = ring[0]; s.add(f[a], f[b], f[c]); s.add(g[a], g[c], g[b]); }
  s.ball([0.13, 0.79, 0.128], 0.034, 8, 1); s.ball([0.13, 0.79, -0.128], 0.034, 8, 1);
  s.ball([0.3, 0.63, 0.1], 0.02, 6, 1); s.ball([0.3, 0.63, -0.1], 0.02, 6, 1);
}
const MAKE: Record<string, (s: Soup) => void> = {
  p: (s) => { s.lathe([...FOOT, [0.15, 0.3], [0.115, 0.46], [0.2, 0.51], [0.2, 0.54], [0.1, 0.57]]); s.ball([0, 0.69, 0], 0.17, 24); },
  r: (s) => {
    s.lathe([...FOOT, [0.21, 0.28], [0.18, 0.6], [0.27, 0.68], [0.27, 0.84], [0.19, 0.84], [0.19, 0.76], [0, 0.76]]);
    for (let k = 0; k < 6; k++) for (let i = 0; i < 4; i++) {
      const a = ((k + i / 6.4) / 6) * 2 * Math.PI, b = ((k + (i + 1) / 6.4) / 6) * 2 * Math.PI, at = (r: number, y: number, t: number): V => [r * Math.cos(t), y, r * Math.sin(t)];
      s.quad(at(0.27, 0.84, a), at(0.27, 0.96, a), at(0.27, 0.96, b), at(0.27, 0.84, b)); s.quad(at(0.19, 0.84, b), at(0.19, 0.96, b), at(0.19, 0.96, a), at(0.19, 0.84, a)); s.quad(at(0.27, 0.96, a), at(0.19, 0.96, a), at(0.19, 0.96, b), at(0.27, 0.96, b));
      if (!i) s.quad(at(0.19, 0.84, a), at(0.19, 0.96, a), at(0.27, 0.96, a), at(0.27, 0.84, a)); if (i === 3) s.quad(at(0.27, 0.84, b), at(0.27, 0.96, b), at(0.19, 0.96, b), at(0.19, 0.84, b));
    }
  },
  n: (s) => { s.lathe([...FOOT, [0.24, 0.21], [0, 0.21]]); horse(s); },
  b: (s) => { s.lathe([...FOOT, [0.16, 0.32], [0.115, 0.58], [0.21, 0.64], [0.21, 0.67], [0.12, 0.7], [0.165, 0.76], [0.19, 0.84], [0.175, 0.93], [0.12, 1.03], [0.05, 1.1]]); s.ball([0, 1.13, 0], 0.055, 12); },
  q: (s) => { s.lathe([...FOOT, [0.17, 0.33], [0.12, 0.72], [0.22, 0.79], [0.22, 0.82], [0.13, 0.85], [0.16, 0.99], [0.25, 1.14], [0.2, 1.16], [0, 1.1]]); for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * Math.PI; s.ball([0.228 * Math.cos(a), 1.16, 0.228 * Math.sin(a)], 0.042, 8); } s.ball([0, 1.18, 0], 0.075, 14); },
  k: (s) => { s.lathe([...FOOT, [0.18, 0.33], [0.13, 0.76], [0.23, 0.83], [0.23, 0.87], [0.14, 0.9], [0.18, 1.04], [0.235, 1.16], [0.17, 1.22], [0.05, 1.26], [0, 1.26]]); s.box([0, 1.37, 0], [0.036, 0.13, 0.036]); s.box([0, 1.4, 0], [0.105, 0.036, 0.036]); },
};
/** Position, normal and darkness for every corner. Edges sharper than a limit stay sharp. */
export function mesh(piece: string): Float32Array {
  const s = new Soup(); MAKE[piece](s);
  const faces: V[] = [], near = new Map<string, number[]>(), key = (v: V) => v.map((x) => Math.round(x * 2000)).join();
  for (let i = 0; i < s.tri.length; i += 3) {
    const [a, b, c] = [s.tri[i], s.tri[i + 1], s.tri[i + 2]], u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]);
    faces.push([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]);
    for (const v of [a, b, c]) { const k = key(v), l = near.get(k); if (l) l.push(i / 3); else near.set(k, [i / 3]); }
  }
  const len = (v: V) => Math.hypot(...v) || 1, out = new Float32Array(s.tri.length * 7);
  s.tri.forEach((v, i) => {
    const f = faces[(i / 3) | 0], n: V = [0, 0, 0];
    for (const j of near.get(key(v))!) { const g = faces[j]; if (f[0] * g[0] + f[1] * g[1] + f[2] * g[2] > 0.62 * len(f) * len(g)) { n[0] += g[0]; n[1] += g[1]; n[2] += g[2]; } }
    const l = len(n); out.set([...v, n[0] / l, n[1] / l, n[2] / l, s.dark[i]], i * 7);
  });
  return out;
}
