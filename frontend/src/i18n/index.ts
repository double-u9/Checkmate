import { AR, LINES as BASE } from './ar.ts';
import { AR_STORY, LINES_STORY } from './ar-story.ts';
import { AR_ME, LINES_ME } from './ar-me.ts';
import { AR_DRILLS, LINES_DRILLS } from './ar-drills.ts';
import { AR_PICS } from './ar-pics.ts';
import { AR_LESSONS, LINES_LESSONS } from './ar-lessons.ts';
import { AR_OPENINGS, LINES_OPENINGS } from './ar-openings.ts';
import { AR_WORDS, LINES_WORDS } from './ar-words.ts';
import { AR_FIND } from './ar-find.ts';
import { AR_ONLINE, LINES_ONLINE } from './ar-online.ts';

import { readSays, sayIn, sayInArabic, type Says, type Spoken, type Voice } from './moves.ts';

export type Lang = 'en' | 'ar' | 'tr' | 'fa' | 'ckb';
type Line = [find: RegExp, put: string];
const LINES: Line[] = [...LINES_LESSONS, ...LINES_OPENINGS, ...LINES_WORDS, ...LINES_ONLINE, ...LINES_ME, ...LINES_DRILLS, ...LINES_STORY, ...BASE];
const words = new Map(`${AR_FIND.trim()}\n${AR_ONLINE.trim()}\n${AR_STORY.trim()}\n${AR_ME.trim()}\n${AR_DRILLS.trim()}\n${AR_WORDS.trim()}\n${AR_OPENINGS.trim()}\n${AR_LESSONS.trim()}\n${AR_PICS.trim()}\n${AR.trim()}`.split('\n').map((l) => l.split('|') as [string, string]));

/** A language that comes in a file of its own, which is fetched when somebody chooses it. */
export interface Pack { words: string; lines: Line[]; says: Says }
interface Book { words: Map<string, string>; lines: Line[]; says?: Spoken }
const books: Partial<Record<Lang, Book>> = { ar: { words, lines: LINES } };
const FILES: Partial<Record<Lang, () => Promise<{ PACK: Pack }>>> = { tr: () => import('./pack-tr.ts'), fa: () => import('./pack-fa.ts'), ckb: () => import('./pack-ckb.ts') };
/** The languages that somebody can choose. */
export const OFFERED = (['en', 'ar', 'tr', 'fa', 'ckb'] as Lang[]).filter((l) => l === 'en' || l === 'ar' || FILES[l]);
export const isReady = (l: Lang) => l === 'en' || !!books[l];
/** In a line that runs from the right, "3 / 10", "10+0" and names in Latin letters would turn around, so each is held together. */
const RUN = /(?:\$\d|[A-Za-z#\d][\w#.'’]*)(?:(?: ?[/+:–] ?| ?- ?| )(?:\$\d|[A-Za-z#\d][\w#.'’]*))*|@\d/g;
const steady = (s: string) => s.replace(RUN, (t) => {
  if (/^[$@]\d$/.test(t)) return `\u2068${t}\u2069`;
  const end = t.match(/[.'’]+$/)?.[0] ?? '', core = end ? t.slice(0, -end.length) : t;
  return /[A-Za-z/+:–-]/.test(core) ? `\u2066${core}\u2069${end}` : t;
});
export async function loadLang(l: Lang): Promise<void> {
  if (isReady(l)) return;
  const { PACK } = await FILES[l]!(), set = isRtl(l) ? steady : (s: string) => s;
  books[l] = { words: new Map(PACK.words.trim().split('\n').map((x) => { const [en, said] = x.split('|'); return [en, said === '=' ? en : set(said)]; })), lines: PACK.lines.map(([find, put]) => [find, set(put)]), says: readSays(PACK.says) };
}

let lang: Lang = 'en', voice: Voice = 'written';
export const setLang = (l: Lang, v: Voice = 'written') => { lang = isReady(l) ? l : 'en'; voice = v; };
/** Every English text that a language has, for the tests. */
export const textsOf = (l: Lang) => [...(books[l]?.words.entries() ?? [])];
export const shapesOf = (l: Lang) => books[l]?.lines ?? [];
export const langNow = () => lang;
export const isRtl = (l: Lang = lang) => l !== 'en' && l !== 'tr';

const PLURAL: Record<string, [one: string, two: string, few: string]> = { 'نقلة': ['نقلة واحدة', 'نقلتين', 'نقلات'], 'لعبة': ['لعبة واحدة', 'لعبتان', 'ألعاب'], 'لغزاً': ['لغز واحد', 'لغزان', 'ألغاز'], 'يوماً': ['يوم واحد', 'يومان', 'أيام'], 'غلطة': ['غلطة واحدة', 'غلطتان', 'غلطات'], 'نقطة': ['نقطة واحدة', 'نقطتين', 'نقاط'] };
/** Arabic counts one, two, a few and many in different words. */
export const counted = (text: string) => text.replace(/(\d+) (نقلة|لعبة|لغزاً|يوماً|غلطة|نقطة)/g, (s, n, noun) => { const [one, two, few] = PLURAL[noun], k = n % 100; return n === '1' ? one : n === '2' ? two : k >= 3 && k <= 10 ? `${n} ${few}` : s; });

/** The text in the language of the app, or the same text when there is no translation. */
export function tr(text: string): string {
  if (lang === 'en' || !/[a-z]/i.test(text)) return text;
  const { words, lines, says } = books[lang]!, count = lang === 'ar' ? counted : (s: string) => s;
  const core = text.trim(), whole = words.get(core);
  if (whole) return text.replace(core, () => whole);
  const numbers = core.match(/\d+(\.\d+)?/g);
  const shape = numbers && words.get(core.replace(/\d+(\.\d+)?/g, '#'));
  if (shape) { let i = 0; return count(shape.replace(/#/g, () => numbers[i++])); }
  for (const [find, put] of lines) { const m = core.match(find); if (m) return count(put.replace(/[$@](\d)/g, (s, n) => (s[0] === '@' ? words.get(m[n]) ?? m[n] : m[n]) ?? '')); }
  const said = core.endsWith('.') && (says ? sayIn(says, core) : sayInArabic(core, voice));
  return said ? text.replace(core, () => count(said)) : text;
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
