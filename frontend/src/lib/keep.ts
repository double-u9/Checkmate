'use client';
/** Remembers what a screen was showing, so that leaving it, going back or reloading loses nothing.
 *  Everything stays in this browser. The oldest entries go first. */
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

const PREFIX = 'checkmate.keep.', INDEX = 'checkmate.kept', MOST = 40;
const mem = new Map<string, unknown>();

export function recall<T>(key: string): T | undefined {
  if (mem.has(key)) return mem.get(key) as T;
  try { const s = localStorage.getItem(PREFIX + key); return s === null ? undefined : (JSON.parse(s) as T); } catch { return undefined; }
}
export function keep(key: string, value: unknown): void {
  if (mem.has(key) && mem.get(key) === value) return;
  mem.set(key, value);
  try {
    if (value === null || value === undefined) { localStorage.removeItem(PREFIX + key); return; }
    const old = JSON.parse(localStorage.getItem(INDEX) ?? '[]') as string[];
    if (old[0] !== key) {
      const all = [key, ...old.filter((k) => k !== key)];
      all.slice(MOST).forEach((k) => localStorage.removeItem(PREFIX + k));
      localStorage.setItem(INDEX, JSON.stringify(all.slice(0, MOST)));
    }
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch { /* no room or no storage: it is still remembered until the page closes */ }
}

export function useKept<T>(key: string, first: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, set] = useState<T>(() => recall<T>(key) ?? first);
  useEffect(() => { keep(key, value); }, [key, value]);
  return [value, set];
}
