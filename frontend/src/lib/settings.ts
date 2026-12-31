'use client';
import { useSyncExternalStore } from 'react';
import { setLang, type Lang } from '@/i18n';
import type { Voice } from '@/i18n/moves';
import { setSound } from './sound';

export type BoardTheme = 'red' | 'ink' | 'paper';
export interface Settings { theme: BoardTheme; sound: boolean; coords: boolean; depth: 'quick' | 'standard' | 'deep'; live: boolean; lang: Lang; voice: Voice; motion: 'full' | 'calm' }
const DEFAULT: Settings = { theme: 'red', sound: true, coords: true, depth: 'standard', live: true, lang: 'en', voice: 'written', motion: 'full' };
export const NODES = { quick: 80_000, standard: 220_000, deep: 800_000 };
const KEY = 'checkmate.settings.v2';
let current: Settings | null = null;
const subs = new Set<() => void>();

/** Puts the choices to work outside React too: the language, its direction, and stillness. */
function apply(s: Settings) {
  setSound(s.sound); setLang(s.lang, s.voice);
  const root = document.documentElement;
  root.lang = s.lang; root.dir = s.lang === 'ar' ? 'rtl' : 'ltr'; root.dataset.motion = s.motion;
}
/** True when the app should keep still. */
export const isCalm = () => read().motion === 'calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;

function read(): Settings {
  if (!current) {
    try { current = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { current = DEFAULT; }
    apply(current!);
  }
  return current!;
}
export function updateSettings(patch: Partial<Settings>) {
  current = { ...read(), ...patch };
  apply(current);
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useSettings(): Settings {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => DEFAULT);
}
