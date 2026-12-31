'use client';
/** Reads aloud with the voices that the device has. Nothing is sent by this app. */
import { useEffect, useState } from 'react';
import { sayable } from '@/core/spoken';
import { isArabic, tr } from '@/i18n';

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
/** A voice on the device itself comes first. */
const voiceFor = (lang: string) => synth()?.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang)).sort((a, b) => Number(b.localService) - Number(a.localService))[0];

/** Whether the device can speak the language of the app. Browsers learn their voices a moment late. */
export function useVoice(): boolean {
  const lang = isArabic() ? 'ar' : 'en', [has, setHas] = useState(() => !!voiceFor(lang));
  useEffect(() => {
    const s = synth(); if (!s) return;
    const look = () => setHas(!!voiceFor(lang));
    const t = setTimeout(look, 0); s.addEventListener?.('voiceschanged', look);
    return () => { clearTimeout(t); s.removeEventListener?.('voiceschanged', look); };
  }, [lang]);
  return has;
}
export function hush() { synth()?.cancel(); }
export function sayAloud(text: string) {
  const s = synth(), ar = isArabic(), voice = voiceFor(ar ? 'ar' : 'en'); if (!s || !voice) return;
  s.cancel();
  const u = new SpeechSynthesisUtterance(sayable(tr(text), ar)); u.voice = voice; u.lang = voice.lang; u.rate = 1;
  s.speak(u);
}
