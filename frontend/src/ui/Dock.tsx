'use client';
import { useEffect, useRef, useState } from 'react';
import { go } from '@/lib/route';
import { isCalm } from '@/lib/settings';
import { Mark } from './Badge';

export interface Section { label: string; href: string; piece: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; current: boolean }

/** The sections of the app as one rank of a board, with a piece on each square. The red square carries its own copy of the
 *  names and enlarges it, and while you hold it, it is a lens of glass. Tap one, use the keyboard, or hold the drop and slide it. */
export function Dock({ sections }: { sections: Section[] }) {
  const nav = useRef<HTMLElement>(null);
  const body = useRef({ x: 0, w: 0, vx: 0, vw: 0, grip: 0, tx: 0, tw: 0, raf: 0, last: 0, set: false });
  const drag = useRef({ on: false, id: -1, from: 0, off: 0, pick: -1, moved: false });
  const [held, setHeld] = useState(false);
  const [glass, setGlass] = useState<'plain' | 'blur'>('blur');
  const current = sections.findIndex((s) => s.current);
  const labels = sections.map((s) => s.label).join('|');
  const links = () => [...(nav.current?.querySelectorAll('a') ?? [])];

  const paint = () => {
    const el = nav.current, b = body.current; if (!el) return;
    const speed = Math.min(Math.abs(b.vx), 2600), s = el.style;
    s.setProperty('--x', `${b.x}px`); s.setProperty('--w', `${b.w}px`);
    s.setProperty('--sx', `${1 + speed / 8000 + b.grip * 0.12}`); s.setProperty('--sy', `${1 - speed / 11000 + b.grip * 0.16}`);
    s.setProperty('--zoom', `${1 + 0.24 * Math.min(1, b.grip + speed / 1500)}`); s.setProperty('--dw', `${el.clientWidth}px`);
    for (const a of links()) a.style.setProperty('--near', Math.max(0, 1 - Math.abs(a.offsetLeft + a.offsetWidth / 2 - b.x - b.w / 2) / a.offsetWidth).toFixed(3));
  };
  const run = () => {
    const b = body.current;
    if (b.raf) return;
    b.last = performance.now();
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
      if (!rest) b.raf = requestAnimationFrame(step);
    };
    b.raf = requestAnimationFrame(step);
  };
  const aim = (i: number, jump = false) => {
    const a = links()[i], b = body.current; if (!a) return;
    b.tx = a.offsetLeft; b.tw = a.offsetWidth;
    if (jump || !b.set || isCalm()) { b.x = b.tx; b.w = b.tw; b.vx = b.vw = 0; b.set = true; paint(); } else run();
  };

  useEffect(() => {
    if (!drag.current.on) aim(current);
    const place = () => { if (!drag.current.on) aim(current, true); };
    let first = true;
    const see = new ResizeObserver(() => { if (!first) place(); first = false; });
    see.observe(nav.current!);
    // Another language can turn the row of sections around without changing its size.
    const turn = new MutationObserver(place); turn.observe(document.documentElement, { attributes: true, attributeFilter: ['dir', 'lang'] });
    void document.fonts?.ready.then(place);
    return () => { see.disconnect(); turn.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, labels]);
  useEffect(() => {
    // A small device gets a dock without glass effects.
    const n = navigator as Navigator & { deviceMemory?: number };
    const small = (n.deviceMemory ?? 8) < 3 || !CSS.supports('backdrop-filter', 'blur(1px)');
    const t = setTimeout(() => setGlass(small ? 'plain' : 'blur')); document.documentElement.dataset.glass = small ? 'plain' : 'blur';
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
        // The first section is on the right in Arabic.
        const lo = Math.min(...all.map((a) => a.offsetLeft)), hi = Math.max(...all.map((a) => a.offsetLeft + a.offsetWidth)) - all[i].offsetWidth, raw = x - all[i].offsetWidth / 2;
        b.tw = all[i].offsetWidth; b.tx = raw < lo ? lo + (raw - lo) * 0.12 : raw > hi ? hi + (raw - hi) * 0.12 : raw;
        if (i !== d.pick) { d.pick = i; try { navigator.vibrate?.(8); } catch { /* not allowed here */ } }
        run();
      }}
      onPointerUp={(e) => { if (e.pointerId === drag.current.id) end(true); }}
      onPointerCancel={() => end(false)}
      onPointerLeave={(e) => { if (e.pointerId === drag.current.id && !drag.current.moved) end(false); }}
      onClickCapture={(e) => { if (drag.current.moved) { e.preventDefault(); e.stopPropagation(); } }}>
      <i className="dock-bar" aria-hidden />
      {sections.map((s) => <a key={s.label} href={s.href} draggable={false} aria-current={s.current ? 'page' : undefined}><Mark of={s.piece} /><span>{s.label}</span></a>)}
      <div className="dock-drop" aria-hidden><div className="dock-copy">{sections.map((s) => <span key={s.label} className="dock-face"><Mark of={s.piece} /><span>{s.label}</span></span>)}</div></div>
    </nav>
  );
}
