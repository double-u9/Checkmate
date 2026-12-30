'use client';
import { useSyncExternalStore } from 'react';

/** Views live in the hash, so that the app works from any folder and any static host. */
const read = () => location.hash.replace(/^#\/?/, '');
const listen = (f: () => void) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); };
export const useRoute = () => useSyncExternalStore(listen, read, () => null as string | null);
export const go = (to: string) => { location.hash = `#/${to}`; window.scrollTo(0, 0); };
