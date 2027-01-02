'use client';
/** Solid pieces over the squares, drawn with WebGL and nothing else. It draws only while something moves. */
import { useEffect, useImperativeHandle, useRef } from 'react';
import { CAM } from '@/core/view3d';
import { usePieces } from '@/lib/pieces';
import { isCalm } from '@/lib/settings';
import { mesh } from './meshes';

export interface SolidMan { id: number; code: string; u: number; v: number }
export interface SolidHandle { hold: (id: number | null, u?: number, v?: number) => void }
const SHADE = `precision mediump float; varying vec3 n; varying vec3 p; varying float k; uniform vec3 fill; uniform vec3 detail; uniform float flat_;
void main(){ if(flat_>.5){ gl_FragColor=vec4(0.,0.,0.,.34); return; }
 vec3 N=normalize(n), V=normalize(vec3(-p.x*.4,.62,.78)), L=normalize(vec3(-.55,.95,.5)), M=normalize(vec3(.9,.35,-.2));
 vec3 c=mix(fill,detail,k); float lum=dot(fill,vec3(.33));
 float dif=max(dot(N,L),0.), back=max(dot(N,M),0.), rim=pow(1.-max(dot(N,V),0.),2.6);
 float spec=pow(max(dot(N,normalize(L+V)),0.),48.);
 float low=smoothstep(-.01,.07,p.y);
 vec3 o=c*(.32+.13*N.y+.64*dif)*mix(.62,1.,low)+vec3(1.,.96,.92)*spec*mix(.6,.22,lum)+mix(vec3(.42,.12,.16),vec3(.12,.1,.09),smoothstep(.2,.7,lum))*(rim*.7+back*.22);
 gl_FragColor=vec4(o,1.); }`;
const PLACE = `attribute vec3 a; attribute vec3 b; attribute float c; varying vec3 n; varying vec3 p; varying float k;
uniform vec4 at; uniform vec4 turn; uniform vec4 cam; uniform vec2 cam2; uniform mediump float flat_;
vec3 spin(vec3 v){ v=vec3(v.x*turn.x-v.z*turn.y,v.y,v.x*turn.y+v.z*turn.x); return vec3(v.x*turn.z+v.y*turn.w,-v.x*turn.w+v.y*turn.z,v.z); }
void main(){ vec3 q=spin(a)*at.w; n=spin(b); k=c; vec3 w=vec3(at.x,at.z,at.y)+q*.125;
 if(flat_>.5) w=vec3(w.x+w.y*.5,.0006,w.z-w.y*.32);
 p=w; float y=cam.w*(w.z*cam.z-w.y*cam.y)+cam2.x, z=cam.w*(w.z*cam.y+w.y*cam.z), e=cam.x-z;
 gl_Position=vec4(2.*cam.x*cam.w*w.x,-2.*cam.x*y,-z*1.2*e*.5-(flat_>.5?.0:.0008)*e,e); }`;
interface Shape { buf: WebGLBuffer; count: number }
interface Body { code: string; u: number; v: number; fu: number; fv: number; tu: number; tv: number; from: number; ms: number; hop: number; up: number; gone?: number; fall: number }
const rgb = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 1.0) as [number, number, number];

function setup(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [kind, src] of [[gl.VERTEX_SHADER, PLACE], [gl.FRAGMENT_SHADER, SHADE]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const u = (n: string) => gl.getUniformLocation(prog, n), where = { at: u('at'), turn: u('turn'), cam: u('cam'), cam2: u('cam2'), fill: u('fill'), detail: u('detail'), flat: u('flat_') };
  const shapes = {} as Record<string, Shape>;
  for (const k of 'pnbrqk') { const data = mesh(k), buf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); shapes[k] = { buf, count: data.length / 7 }; }
  const slots = ['a', 'b', 'c'].map((n) => gl.getAttribLocation(prog, n)); slots.forEach((s) => gl.enableVertexAttribArray(s));
  gl.uniform4f(where.cam, CAM.d, CAM.sin, CAM.cos, CAM.s); gl.uniform2f(where.cam2, CAM.t, 0);
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return { gl, where, shapes, bind(s: Shape) { gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.vertexAttribPointer(slots[0], 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(slots[1], 3, gl.FLOAT, false, 28, 12); gl.vertexAttribPointer(slots[2], 1, gl.FLOAT, false, 28, 24); } };
}

/** Sends every piece on its way to where it now stands. True when the held one has been put down. */
function arrange(all: Map<number, Body>, men: SolidMan[], held: { id: number; u: number; v: number } | null, turned: boolean, slow: boolean) {
  const now = performance.now(), calm = isCalm(); let landed = false;
  const here = new Set(men.map((m) => m.id));
  for (const [id, b] of all) if (!here.has(id) && !b.gone) { if (calm) all.delete(id); else b.gone = now + (slow ? 1500 : 130); }
  for (const m of men) {
    const b = all.get(m.id);
    if (!b || turned || calm) { all.set(m.id, { code: m.code, u: m.u, v: m.v, fu: m.u, fv: m.v, tu: m.u, tv: m.v, from: 0, ms: 0, hop: 0, up: 0, fall: b?.fall ?? 0 }); continue; }
    b.code = m.code; b.gone = undefined;
    if (b.tu === m.u && b.tv === m.v) continue;
    const h = held?.id === m.id ? held : null; if (h) landed = true;
    const far = Math.hypot(m.u - (h?.u ?? b.u), m.v - (h?.v ?? b.v));
    Object.assign(b, { fu: h?.u ?? b.u, fv: h?.v ?? b.v, tu: m.u, tv: m.v, from: now, ms: slow ? 1900 : h ? 120 : 230 + far * 260, hop: h ? 0 : m.code.toLowerCase() === 'n' ? 0.13 : 0.018 });
  }
  return landed;
}

export function Solid({ men, flipped, picked, fallen, slow, onFail, ref }: { men: SolidMan[]; flipped: boolean; /** Lifted a little. */ picked?: number; /** A king that was mated. */ fallen?: number; slow?: boolean; onFail: () => void; ref?: React.Ref<SolidHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<ReturnType<typeof setup>>(null), raf = useRef(0), prev = useRef(0);
  const bodies = useRef(new Map<number, Body>()), held = useRef<{ id: number; u: number; v: number } | null>(null);
  const own = usePieces(), look = useRef({ flipped, picked, fallen, white: '#f4eee3', black: '#303037' });
  const wake = useRef<() => void>(() => undefined);

  useImperativeHandle(ref, () => ({ hold(id, u = 0, v = 0) {
    const h = held.current, b = h && id === null ? bodies.current.get(h.id) : undefined;
    // A piece that was let go and did not move glides back to its square.
    if (h && b && !isCalm()) Object.assign(b, { fu: h.u, fv: h.v, from: performance.now(), ms: 210, hop: 0 });
    held.current = id === null ? null : { id, u, v }; wake.current();
  } }), []);

  useEffect(() => {
    const el = canvas.current!, s = (stage.current = setup(el));
    if (!s) { onFail(); return; }
    const all = bodies.current, { gl, where } = s;
    const draw = (now: number) => {
      const dt = Math.min(50, now - prev.current || 16), o = look.current; prev.current = now; raf.current = 0;
      const w = Math.min(1400, Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1))); if (el.width !== w) { el.width = w; el.height = w; }
      gl.viewport(0, 0, w, w); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      let busy = !!held.current; const calm = isCalm();
      const list = [...all].map(([id, m]) => {
        const t = m.ms ? Math.min(1, (now - m.from) / m.ms) : 1, e = 1 - (1 - t) ** 3; if (t < 1) busy = true;
        m.u = m.fu + (m.tu - m.fu) * e; m.v = m.fv + (m.tv - m.fv) * e;
        const h = held.current?.id === id ? held.current : null, aim = h ? 0.05 : o.picked === id ? 0.03 : 0;
        m.up = calm ? aim : m.up + (aim - m.up) * Math.min(1, dt / 70); if (Math.abs(m.up - aim) > 0.0004) busy = true;
        const lie = o.fallen === id ? 1 : 0; m.fall = calm ? lie : m.fall + (lie - m.fall) * Math.min(1, dt / 150); if (Math.abs(m.fall - lie) > 0.004) busy = true;
        let size = 1; if (m.gone) { size = Math.max(0, 1 - (now - m.gone) / 230); busy = true; if (!size) all.delete(id); }
        return { m, x: h?.u ?? m.u, y: h?.v ?? m.v, up: m.up + m.hop * Math.sin(Math.PI * t), size };
      }).filter((x) => x.size > 0);
      const paint = (flat: boolean) => { for (const { m, x, y, up, size } of list) {
        const k = m.code.toLowerCase(), white = m.code !== k, shape = s.shapes[k]; s.bind(shape);
        const dir = (white !== o.flipped ? -Math.PI / 2 : Math.PI / 2) + (k === 'n' ? (o.flipped ? -0.95 : 0.95) * (white ? 1 : -1) : k === 'k' ? Math.PI / 2 : 0), tip = m.fall * 1.42;
        gl.uniform4f(where.at, x, y, up, size); gl.uniform4f(where.turn, Math.cos(dir), Math.sin(dir), Math.cos(tip), Math.sin(tip));
        if (!flat) { gl.uniform3f(where.fill, ...rgb(white ? o.white : o.black)); gl.uniform3f(where.detail, ...rgb(white ? '#0b0b0c' : '#f0203f')); }
        gl.drawArrays(gl.TRIANGLES, 0, shape.count);
      } };
      // Every place gets one shadow, however many pieces throw one.
      gl.uniform1f(where.flat, 1); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); paint(true);
      gl.uniform1f(where.flat, 0); gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); paint(false);
      if (busy) raf.current ||= requestAnimationFrame(draw);
    };
    wake.current = () => { if (!raf.current) { prev.current = performance.now(); raf.current = requestAnimationFrame(draw); } };
    const watch = new ResizeObserver(() => wake.current()); watch.observe(el);
    const lost = (e: Event) => { e.preventDefault(); onFail(); }; el.addEventListener('webglcontextlost', lost);
    wake.current();
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; watch.disconnect(); el.removeEventListener('webglcontextlost', lost); all.clear(); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
    // The stage is built once and reads everything else from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const turned = look.current.flipped !== flipped;
    look.current = { flipped, picked, fallen, white: own.on ? own.wf : '#f4eee3', black: own.on ? own.bf : '#303037' };
    if (arrange(bodies.current, men, held.current, turned, !!slow)) held.current = null;
    wake.current();
  }, [men, flipped, picked, fallen, slow, own]);

  return <canvas ref={canvas} className="solid" aria-hidden />;
}
