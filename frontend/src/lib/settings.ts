'use client';
import { useSyncExternalStore } from 'react';
import { isReady, isRtl, OFFERED, loadLang, setLang, type Lang } from '@/i18n';
import type { Voice } from '@/i18n/moves';
import { setSound } from './sound';
import { setFaces } from '@/ui/art';

export type BoardTheme = 'red' | 'ink' | 'paper' | 'wine' | 'ember' | 'print';
/** Looks that are earned, with the level that opens each. */
export const EARNED: [BoardTheme, string, number][] = [['wine', 'Wine', 3], ['ember', 'Ember', 6], ['print', 'Old print', 10]];
export interface Settings { view: 'flat' | 'solid'; /** For children: pieces with faces, lessons first, and no strangers. */ kids: boolean; theme: BoardTheme; sound: boolean; coords: boolean; depth: 'quick' | 'standard' | 'deep'; live: boolean; lang: Lang; voice: Voice; motion: 'full' | 'calm'; /** The board shows who is winning: its light and its cracks. */ mood: boolean; music: boolean; sight: 'red' | 'blue'; hand: 'off' | 'right' | 'left' }
const DEFAULT: Settings = { theme: 'red', sound: true, coords: true, depth: 'standard', live: true, lang: 'en', voice: 'written', motion: 'full', mood: true, music: false, sight: 'red', hand: 'off', kids: false, view: 'flat' };
export const NODES = { quick: 80_000, standard: 220_000, deep: 800_000 };
const KEY = 'checkmate.settings.v2';
let current: Settings | null = null, wanted: Lang | null = null;
let failed = false;
/** True after a language could not be fetched, as without a connection. */
export const useLangFailed = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => failed, () => false);
const subs = new Set<() => void>();

/** Puts the choices to work outside React too: the language, its direction, and stillness. */
function apply(s: Settings) {
  setSound(s.sound); setFaces(s.kids); setLang(s.lang, s.voice);
  const root = document.documentElement;
  root.lang = s.lang; root.dir = isRtl(s.lang) ? 'rtl' : 'ltr'; root.dataset.motion = s.motion; root.dataset.sight = s.sight; root.dataset.hand = s.hand; root.dataset.kids = String(s.kids);
}
/** True until somebody has chosen anything here. */
export const firstVisit = () => { try { return localStorage.getItem(KEY) === null; } catch { return false; } };
/** True when the app should keep still. */
export const isCalm = () => read().motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function read(): Settings {
  if (!current) {
    try { current = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { current = DEFAULT; }
    if (!OFFERED.includes(current!.lang)) current = { ...current!, lang: 'en' };
    const { lang } = current!;
    if (!isReady(lang)) {
      // The words of this language are in a file of their own. The page stays covered until they are here, or until it is clear that they will not come.
      wanted = lang; current = { ...current!, lang: 'en' };
      loadLang(lang).then(() => { current = { ...read(), lang }; apply(current); }, () => undefined).then(() => { wanted = null; delete document.documentElement.dataset.wait; subs.forEach((f) => f()); });
    }
    apply(current!);
  }
  return current!;
}
export function updateSettings(patch: Partial<Settings>) {
  const { lang } = patch;
  if (lang && !isReady(lang)) { loadLang(lang).then(() => updateSettings(patch), () => { failed = true; subs.forEach((f) => f()); }); return; }
  if (lang) { wanted = null; failed = false; }
  current = { ...read(), ...patch };
  apply(current);
  try { localStorage.setItem(KEY, JSON.stringify(wanted ? { ...current, lang: wanted } : current)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useSettings(): Settings {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => DEFAULT);
}
