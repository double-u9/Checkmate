'use client';
import { useSyncExternalStore } from 'react';
import { setSound } from './sound';

export type BoardTheme = 'red' | 'ink' | 'paper';
export interface Settings { theme: BoardTheme; sound: boolean; coords: boolean; depth: 'quick' | 'standard' | 'deep'; live: boolean }
const DEFAULT: Settings = { theme: 'red', sound: true, coords: true, depth: 'standard', live: true };
export const NODES = { quick: 80_000, standard: 220_000, deep: 800_000 };
const KEY = 'checkmate.settings.v2';
let current: Settings | null = null;
const subs = new Set<() => void>();

function read(): Settings {
  if (!current) {
    try { current = { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { current = DEFAULT; }
    setSound(current!.sound);
  }
  return current!;
}
export function updateSettings(patch: Partial<Settings>) {
  current = { ...read(), ...patch };
  setSound(current.sound);
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}
export function useSettings(): Settings {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => DEFAULT);
}
