'use client';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { go } from '@/lib/route';

export interface Section { label: string; href: string; icon: LucideIcon; current: boolean }

/** What the drop of glass does to the picture under it: nothing in the middle, and a strong bend at the rim. */
const LENS = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80" preserveAspectRatio="none"><defs><linearGradient id="r"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient><filter id="f"><feGaussianBlur stdDeviation="6"/></filter></defs><path d="M0 0h100v80H0z"/><path fill="url(#r)" d="M0 0h100v80H0z"/><path fill="url(#b)" style="mix-blend-mode:screen" d="M0 0h100v80H0z"/><rect x="13" y="12" width="74" height="56" rx="28" fill="#800080" filter="url(#f)"/></svg>')}`;

/** The sections of the app under a drop of glass. Tap one, use the keyboard, or hold the drop and slide it. */
export function Dock({ sections }: { sections: Section[] }) {
  const nav = useRef<HTMLElement>(null), bend = useRef<SVGFEDisplacementMapElement>(null);
  const body = useRef({ x: 0, w: 0, vx: 0, vw: 0, grip: 0, tx: 0, tw: 0, raf: 0, last: 0, set: false });
  const drag = useRef({ on: false, id: -1, from: 0, off: 0, pick: -1, moved: false });
  const [held, setHeld] = useState(false);
  const [glass, setGlass] = useState<'plain' | 'blur' | 'lens'>('blur');
  const current = sections.findIndex((s) => s.current);
  const links = () => [...nav.current!.querySelectorAll('a')];

  const paint = () => {
    const el = nav.current, b = body.current; if (!el) return;
    const speed = Math.min(Math.abs(b.vx), 2600), s = el.style;
    s.setProperty('--x', `${b.x}px`); s.setProperty('--w', `${b.w}px`);
    s.setProperty('--sx', `${1 + speed / 8000 + b.grip * 0.12}`); s.setProperty('--sy', `${1 - speed / 11000 + b.grip * 0.16}`);
    bend.current?.setAttribute('scale', (0.5 * Math.min(1, b.grip + speed / 900)).toFixed(3));
    for (const a of links()) a.style.setProperty('--near', Math.max(0, 1 - Math.abs(a.offsetLeft + a.offsetWidth / 2 - b.x - b.w / 2) / a.offsetWidth).toFixed(3));
  };
  const run = () => {
    const b = body.current;
    if (b.raf) return;
    b.last = performance.now(); nav.current!.dataset.live = '';
    const step = (now: number) => {
      // A spring, worked out in small fixed steps, so that a slow frame cannot throw the drop off the dock.
      let left = Math.min(0.05, (now - b.last) / 1000); b.last = now;
      const on = drag.current.moved, stiff = on ? 900 : 330, damp = on ? 46 : 25;
      for (; left > 0; left -= 0.004) {
        b.vx += ((b.tx - b.x) * stiff - b.vx * damp) * 0.004; b.x += b.vx * 0.004;
        b.vw += ((b.tw - b.w) * 330 - b.vw * 30) * 0.004; b.w += b.vw * 0.004;
        b.grip += ((drag.current.on ? 1 : 0) - b.grip) * 0.05;
      }
      const rest = Math.abs(b.tx - b.x) < 0.2 && Math.abs(b.vx) < 4 && Math.abs(b.tw - b.w) < 0.2 && Math.abs(b.grip - (drag.current.on ? 1 : 0)) < 0.01;
      if (rest) { b.x = b.tx; b.w = b.tw; b.vx = b.vw = 0; b.grip = drag.current.on ? 1 : 0; b.raf = 0; }
      paint();
      if (rest && !drag.current.on && nav.current) delete nav.current.dataset.live;
      if (!rest) b.raf = requestAnimationFrame(step);
    };
    b.raf = requestAnimationFrame(step);
  };
  const aim = (i: number, jump = false) => {
    const a = links()[i], b = body.current; if (!a) return;
    b.tx = a.offsetLeft; b.tw = a.offsetWidth;
    if (jump || !b.set || matchMedia('(prefers-reduced-motion: reduce)').matches) { b.x = b.tx; b.w = b.tw; b.vx = b.vw = 0; b.set = true; paint(); } else run();
  };

  useEffect(() => {
    if (!drag.current.on) aim(current);
    const place = () => { if (!drag.current.on) aim(current, true); };
    let first = true;
    const see = new ResizeObserver(() => { if (!first) place(); first = false; });
    see.observe(nav.current!); void document.fonts?.ready.then(place);
    return () => see.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);
  useEffect(() => {
    // Only Chrome's family bends what is behind an element, and a small device gets a dock without glass effects.
    const n = navigator as Navigator & { deviceMemory?: number; userAgentData?: unknown };
    const small = (n.deviceMemory ?? 8) < 3 || !CSS.supports('backdrop-filter', 'blur(1px)');
    const t = setTimeout(() => setGlass(small ? 'plain' : n.userAgentData ? 'lens' : 'blur'));
    const b = body.current;
    return () => { clearTimeout(t); cancelAnimationFrame(b.raf); b.raf = 0; };
  }, []);

  const at = (x: number) => { let best = 0, gap = Infinity; links().forEach((a, i) => { const d = Math.abs(a.offsetLeft + a.offsetWidth / 2 - x); if (d < gap) { gap = d; best = i; } }); return best; };
  const end = (go_: boolean) => {
    const d = drag.current; if (!d.on) return;
    d.on = false; setHeld(false);
    const pick = go_ && d.moved ? d.pick : current;
    if (d.moved || !go_) aim(pick); else run();
    if (go_ && d.moved && pick !== current) go(sections[pick].href.slice(2));
    setTimeout(() => { d.moved = false; }, 0);
  };
  return (
    <nav aria-label="Main" className="dock" ref={nav} data-held={held || undefined} data-glass={glass}
      onPointerDown={(e) => {
        if (e.button || drag.current.on) return;
        const x = e.clientX - nav.current!.getBoundingClientRect().left, i = at(x);
        drag.current = { on: true, id: e.pointerId, from: e.clientX, off: 0, pick: i, moved: false };
        setHeld(true); aim(i);
      }}
      onPointerMove={(e) => {
        const d = drag.current, b = body.current; if (!d.on || e.pointerId !== d.id) return;
        if (!d.moved) { if (Math.abs(e.clientX - d.from) < 7) return; d.moved = true; nav.current!.setPointerCapture(d.id); }
        const all = links(), x = e.clientX - nav.current!.getBoundingClientRect().left, i = at(x);
        const lo = all[0].offsetLeft, last = all[all.length - 1], hi = last.offsetLeft + last.offsetWidth - all[i].offsetWidth, raw = x - all[i].offsetWidth / 2;
        b.tw = all[i].offsetWidth; b.tx = raw < lo ? lo + (raw - lo) * 0.12 : raw > hi ? hi + (raw - hi) * 0.12 : raw;
        if (i !== d.pick) { d.pick = i; try { navigator.vibrate?.(8); } catch { /* not allowed here */ } }
        run();
      }}
      onPointerUp={(e) => { if (e.pointerId === drag.current.id) end(true); }}
      onPointerCancel={() => end(false)}
      onPointerLeave={(e) => { if (e.pointerId === drag.current.id && !drag.current.moved) end(false); }}
      onClickCapture={(e) => { if (drag.current.moved) { e.preventDefault(); e.stopPropagation(); } }}>
      <i className="dock-bar" aria-hidden /><i className="dock-pool" aria-hidden />
      {sections.map((s) => <a key={s.label} href={s.href} draggable={false} aria-current={s.current ? 'page' : undefined}><s.icon size={22} /><span>{s.label}</span></a>)}
      <i className="dock-drop" aria-hidden />
      <svg width="0" height="0" aria-hidden><filter id="drop" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" colorInterpolationFilters="sRGB"><feImage href={LENS} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map" /><feDisplacementMap ref={bend} in="SourceGraphic" in2="map" scale="0.5" xChannelSelector="R" yChannelSelector="B" /></filter></svg>
    </nav>
  );
}
