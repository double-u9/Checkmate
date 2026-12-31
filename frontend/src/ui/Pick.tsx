'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';

export interface Option<T> { value: T; text: string; lang?: string; look?: string; locked?: boolean }

/** One choice out of a few, under a drop of glass. Every option is at least as wide as its words, so a long one takes a wider place or a row of its own. */
export function Pick<T extends string>({ name, title, options, value, onPick, note, quiet = false }: { name: string; title: string; options: Option<T>[]; value: T; onPick: (v: T) => void; note?: string; quiet?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  const place = () => {
    const el = bar.current, on = el?.querySelector<HTMLElement>('label:has(:checked)'); if (!el || !on) return;
    for (const [k, v] of [['--x', on.offsetLeft], ['--y', on.offsetTop], ['--w', on.offsetWidth], ['--h', on.offsetHeight]] as const) el.style.setProperty(k, `${v}px`);
  };
  useLayoutEffect(place);
  useEffect(() => {
    const el = bar.current!, see = new ResizeObserver(place);
    // The words change width with the language and the font, and the bar does not always.
    see.observe(el); el.querySelectorAll('label').forEach((l) => see.observe(l));
    return () => see.disconnect();
  }, [options.length]);
  return (
    <fieldset className="pick"><legend className={quiet ? 'sr' : undefined}>{title}</legend>
      <div ref={bar} data-looks={options.some((o) => o.look) || undefined}><i className="pick-drop" aria-hidden />
        {options.map((o) => <label key={o.value} lang={o.lang}><input type="radio" name={name} checked={value === o.value} disabled={o.locked} onChange={() => onPick(o.value)} />{o.look && <i data-look={o.look} aria-hidden />}<span>{o.text}</span></label>)}
      </div>{note && <p className="dim">{note}</p>}</fieldset>
  );
}
