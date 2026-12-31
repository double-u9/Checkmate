import { AR, LINES as BASE } from './ar.ts';
import { AR_STORY, LINES_STORY } from './ar-story.ts';
import { AR_ME, LINES_ME } from './ar-me.ts';
import { AR_DRILLS, LINES_DRILLS } from './ar-drills.ts';
import { AR_PICS } from './ar-pics.ts';
import { AR_LESSONS, LINES_LESSONS } from './ar-lessons.ts';
import { AR_OPENINGS, LINES_OPENINGS } from './ar-openings.ts';
import { AR_WORDS, LINES_WORDS } from './ar-words.ts';
import { AR_ONLINE, LINES_ONLINE } from './ar-online.ts';

import { sayInArabic, type Voice } from './moves.ts';

export type Lang = 'en' | 'ar';
const LINES = [...LINES_LESSONS, ...LINES_OPENINGS, ...LINES_WORDS, ...LINES_ONLINE, ...LINES_ME, ...LINES_DRILLS, ...LINES_STORY, ...BASE];
const words = new Map(`${AR_ONLINE.trim()}\n${AR_STORY.trim()}\n${AR_ME.trim()}\n${AR_DRILLS.trim()}\n${AR_WORDS.trim()}\n${AR_OPENINGS.trim()}\n${AR_LESSONS.trim()}\n${AR_PICS.trim()}\n${AR.trim()}`.split('\n').map((l) => l.split('|') as [string, string]));
let lang: Lang = 'en', voice: Voice = 'written';
export const setLang = (l: Lang, v: Voice = 'written') => { lang = l; voice = v; };
export const isArabic = () => lang === 'ar';

const PLURAL: Record<string, [one: string, two: string, few: string]> = { 'نقلة': ['نقلة واحدة', 'نقلتين', 'نقلات'], 'لعبة': ['لعبة واحدة', 'لعبتان', 'ألعاب'], 'لغزاً': ['لغز واحد', 'لغزان', 'ألغاز'], 'يوماً': ['يوم واحد', 'يومان', 'أيام'], 'غلطة': ['غلطة واحدة', 'غلطتان', 'غلطات'], 'نقطة': ['نقطة واحدة', 'نقطتين', 'نقاط'] };
/** Arabic counts one, two, a few and many in different words. */
export const counted = (text: string) => text.replace(/(\d+) (نقلة|لعبة|لغزاً|يوماً|غلطة|نقطة)/g, (s, n, noun) => { const [one, two, few] = PLURAL[noun], k = n % 100; return n === '1' ? one : n === '2' ? two : k >= 3 && k <= 10 ? `${n} ${few}` : s; });

/** The text in the language of the app, or the same text when there is no translation. */
export function tr(text: string): string {
  if (lang === 'en' || !/[a-z]/i.test(text)) return text;
  const core = text.trim(), whole = words.get(core);
  if (whole) return text.replace(core, () => whole);
  const numbers = core.match(/\d+(\.\d+)?/g);
  const shape = numbers && words.get(core.replace(/\d+(\.\d+)?/g, '#'));
  if (shape) { let i = 0; return counted(shape.replace(/#/g, () => numbers[i++])); }
  for (const [find, put] of LINES) { const m = core.match(find); if (m) return counted(put.replace(/[$@](\d)/g, (s, n) => (s[0] === '@' ? words.get(m[n]) ?? m[n] : m[n]) ?? '')); }
  const said = core.endsWith('.') && sayInArabic(core, voice);
  return said ? text.replace(core, () => counted(said)) : text;
}

const SPOKEN = ['title', 'aria-label', 'placeholder', 'alt', 'label'];
/** Translates the text and the labels of an element as it is made, so that the screens are written once, in English. */
export function speak<P>(props: P): P {
  if (lang === 'en' || !props) return props;
  const p = { ...props } as Record<string, unknown>, kids = p.children;
  for (const k of SPOKEN) if (typeof p[k] === 'string') p[k] = tr(p[k] as string);
  if (typeof kids === 'string') p.children = tr(kids);
  else if (Array.isArray(kids)) {
    // Text that React holds in pieces, such as a word, a number and a word, is put together before it is looked up.
    const out: unknown[] = [...kids];
    for (let i = 0; i < out.length; i++) {
      let end = i, text = '';
      while (end < out.length && ['string', 'number'].includes(typeof out[end])) text += out[end++];
      if (end === i) continue;
      const said = tr(text);
      if (said !== text) for (let k = i; k < end; k++) out[k] = k === i ? said : null;
      else for (let k = i; k < end; k++) if (typeof out[k] === 'string') out[k] = tr(out[k] as string);
      i = end;
    }
    p.children = out;
  }
  return p as P;
}
