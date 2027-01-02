'use client';
/** Sounds are synthesised, so there are no audio files to download or to borrow. */
import type { Rating } from '@/core/types';

let ctx: AudioContext | null = null;
let enabled = true;
export const setSound = (on: boolean) => { enabled = on; };

function audio(): AudioContext | null {
  if (!enabled || typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Gets the sound ready inside a touch, for a cue that follows a moment later. */
export const wakeSound = () => { audio(); };

/** Music for a game: a low drone and a heart that beats faster as the danger grows. 0 is calm, 1 is the edge. */
let score: { low: OscillatorNode; sour: OscillatorNode; all: GainNode; edge: GainNode; f: BiquadFilterNode; at: number; next: ReturnType<typeof setTimeout> } | null = null;
export function tension(level: number | null) {
  const a = level === null ? null : audio();
  if (level === null || !a) {
    if (score && ctx) { const s = score; clearTimeout(s.next); s.all.gain.setTargetAtTime(0, ctx.currentTime, 0.25); setTimeout(() => { s.low.stop(); s.sour.stop(); }, 1500); }
    score = null; return;
  }
  if (!score) {
    const low = a.createOscillator(), sour = a.createOscillator(), all = a.createGain(), edge = a.createGain(), f = a.createBiquadFilter();
    low.type = sour.type = 'sawtooth'; low.frequency.value = 55; sour.frequency.value = 58.3; f.type = 'lowpass'; all.gain.value = 0; edge.gain.value = 0;
    low.connect(f); sour.connect(edge).connect(f); f.connect(all).connect(a.destination); low.start(); sour.start();
    score = { low, sour, all, edge, f, at: level, next: setTimeout(beat, 400) };
  }
  score.at = level;
  const t = a.currentTime;
  score.all.gain.setTargetAtTime(0.035 + level * 0.05, t, 0.8); score.edge.gain.setTargetAtTime(level * level * 0.8, t, 0.8); score.f.frequency.setTargetAtTime(140 + level * 520, t, 0.8);
}
function beat() {
  if (!score || !ctx) return;
  if (!enabled) return tension(null);
  if (!document.hidden) { const t = ctx.currentTime + 0.01, g = 0.16 + score.at * 0.3; tone(ctx, t, 62, 0.16, g, 'sine', 38); tone(ctx, t + 0.17, 54, 0.14, g * 0.7, 'sine', 36); }
  score.next = setTimeout(beat, 60000 / (48 + score.at * 84));
}

/** While a video is being made, the same sounds also go into it. */
let mix: { all: GainNode; tape: MediaStreamAudioDestinationNode } | null = null;
const out = (a: AudioContext): AudioNode => mix?.all ?? a.destination;
export function startTape(): MediaStreamTrack | null {
  const a = audio(); if (!a) return null;
  const all = a.createGain(), tape = a.createMediaStreamDestination();
  all.connect(a.destination); all.connect(tape); mix = { all, tape };
  return tape.stream.getAudioTracks()[0] ?? null;
}
export const stopTape = () => { mix = null; };

function knock(a: AudioContext, at: number, pitch: number, gain: number) {
  const len = 0.09, buf = a.createBuffer(1, Math.floor(a.sampleRate * len), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.11));
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = pitch * 5; f.Q.value = 1.1;
  const g = a.createGain(); g.gain.value = gain * 1.3;
  src.connect(f).connect(g).connect(out(a)); src.start(at);
  tone(a, at, pitch, 0.08, gain, 'sine', pitch * 0.6);
}
function tone(a: AudioContext, at: number, freq: number, len: number, gain: number, type: OscillatorType = 'sine', end = freq) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(end, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out(a)); o.start(at); o.stop(at + len + 0.02);
}

/** A touch of vibration on phones that have it. It follows the sound switch. */
function buzz(pattern: number | number[]) {
  if (enabled && typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}

export type Cue = 'move' | 'capture' | 'check' | 'castle' | 'end' | 'wrong' | 'right';
export function play(cue: Cue) {
  if (cue === 'capture') buzz(14);
  if (cue === 'check') buzz([18, 40, 18]);
  if (cue === 'end') buzz([30, 50, 90]);
  const a = audio(); if (!a) return;
  const t = a.currentTime + 0.005;
  if (cue === 'move') knock(a, t, 210, 0.5);
  if (cue === 'castle') { knock(a, t, 210, 0.45); knock(a, t + 0.09, 180, 0.45); }
  if (cue === 'capture') { knock(a, t, 300, 0.6); knock(a, t + 0.045, 140, 0.55); }
  if (cue === 'check') { knock(a, t, 230, 0.5); tone(a, t + 0.03, 740, 0.16, 0.09, 'triangle'); }
  if (cue === 'end') { knock(a, t, 110, 0.8); tone(a, t, 98, 0.9, 0.22, 'sine', 65); }
  if (cue === 'wrong') tone(a, t, 170, 0.2, 0.14, 'triangle', 120);
  if (cue === 'right') { tone(a, t, 520, 0.12, 0.1, 'triangle'); tone(a, t + 0.09, 780, 0.2, 0.1, 'triangle'); }
}
export function cueFor(san: string): Cue {
  if (san.endsWith('#')) return 'end';
  if (san.endsWith('+')) return 'check';
  if (san.includes('x')) return 'capture';
  return san.startsWith('O-O') ? 'castle' : 'move';
}
/** The stamp that lands with a rating. */
export function playRating(r: Rating) {
  if (r === 'brilliant') buzz([0, 180, 22, 40, 50]);
  if (r === 'blunder') buzz([0, 180, 110]);
  const a = audio(); if (!a) return;
  const t = a.currentTime + 0.18;
  if (r === 'brilliant') {
    knock(a, t, 80, 0.9);
    [392, 587, 784, 1175].forEach((f, i) => tone(a, t + 0.05 + i * 0.055, f, 0.9 - i * 0.1, 0.075, 'triangle'));
    tone(a, t + 0.3, 2350, 0.7, 0.02);
  } else if (r === 'great') { tone(a, t, 587, 0.3, 0.08, 'triangle'); tone(a, t + 0.07, 880, 0.4, 0.08, 'triangle'); }
  else if (r === 'blunder') { tone(a, t, 130, 0.5, 0.2, 'sawtooth', 52); }
  else if (r === 'mistake' || r === 'miss') tone(a, t, 165, 0.28, 0.12, 'triangle', 104);
}
/** The end of a game against the engine. */
export function playFinale(how: 'win' | 'loss' | 'draw') {
  buzz(how === 'win' ? [60, 60, 30, 60, 30, 60, 120] : how === 'loss' ? [40, 500, 40, 500, 160] : [50, 90, 50]);
  const a = audio(); if (!a) return;
  const t = a.currentTime + 0.05;
  if (how === 'win') {
    knock(a, t, 70, 1); tone(a, t, 55, 1.1, 0.3, 'sine', 36);
    for (let i = 0; i < 8; i++) knock(a, t + 0.55 + i * 0.075, 170 + i * 26, 0.4);
    [392, 494, 587, 784, 988].forEach((f, i) => tone(a, t + 1.25 + i * 0.1, f, 1.1 - i * 0.1, 0.09, 'triangle'));
    [392, 587, 784].forEach((f) => tone(a, t + 1.95, f, 1.4, 0.06, 'triangle'));
  } else if (how === 'loss') {
    for (let i = 0; i < 7; i++) knock(a, t + i * 0.2, 150 - i * 12, 0.42);
    [294, 233, 175].forEach((f, i) => tone(a, t + 1.5 + i * 0.28, f, 0.9, 0.08, 'triangle', f * 0.97));
    knock(a, t + 2.35, 60, 1); tone(a, t + 2.35, 49, 1.3, 0.25, 'sine', 40);
  } else { knock(a, t + 0.2, 240, 0.6); knock(a, t + 0.45, 120, 0.7); [392, 392].forEach((f, i) => tone(a, t + 0.9 + i * 0.28, f, 0.7, 0.08, 'triangle')); }
}
