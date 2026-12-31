'use client';
/** Listens for one spoken move at a time. The browser turns speech into text, not this app. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { langNow, type Lang } from '@/i18n';

interface Hearing { lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean; start(): void; abort(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const EAR: Record<Lang, string> = { en: 'en-US', ar: 'ar-IQ', tr: 'tr-TR', fa: 'fa-IR', ckb: 'ckb-IQ' };
type Maker = new () => Hearing;
const maker = () => { const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }; return typeof window === 'undefined' ? undefined : w.SpeechRecognition ?? w.webkitSpeechRecognition; };
export const canHear = () => !!maker();

/** While `on`, listens again after every pause. `onText` gets the different readings of what was said. */
export function useMic(on: boolean, onText: (readings: string[]) => void) {
  const [state, setState] = useState<{ live: boolean; error?: string }>({ live: false }), tell = useRef(onText);
  useEffect(() => { tell.current = onText; }, [onText]);
  const clear = useCallback(() => setState({ live: false }), []);
  useEffect(() => {
    const M = maker(); if (!on || !M) return;
    let gone = false, again: ReturnType<typeof setTimeout> | undefined, h: Hearing | undefined, tries = 0;
    const listen = () => {
      if (gone) return;
      // The app does not listen to its own voice.
      if (window.speechSynthesis?.speaking) { again = setTimeout(listen, 300); return; }
      const r = h = new M(); r.lang = EAR[langNow()]; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
      r.onresult = (e) => { tries = 0; const last = e.results[e.results.length - 1]; tell.current(Array.from(last, (a) => a.transcript)); };
      r.onerror = (e) => {
        if (gone || e.error === 'aborted' || e.error === 'no-speech') return;
        gone = true; setState({ live: false, error: e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone is not allowed for this site.' : e.error === 'network' ? 'This browser needs a connection to understand speech.' : 'This browser could not listen.' });
      };
      r.onend = () => { if (!gone) again = setTimeout(listen, ++tries > 20 ? 3000 : 350); };
      try { r.start(); setState({ live: true }); } catch { again = setTimeout(listen, 800); }
    };
    again = setTimeout(listen, 0);
    return () => { gone = true; clearTimeout(again); h?.abort(); setState((s) => (s.live ? { live: false } : s)); };
  }, [on]);
  return { ...state, clear };
}
