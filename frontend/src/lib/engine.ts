'use client';
/** Stockfish in Web Workers. Nothing leaves the device. */
import { Uci, EngineError, type SearchOptions } from '@/core/uci';
import { Pool } from '@/core/pool';
import type { Analyser } from '@/core/review';

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const ENGINE = 'Stockfish 19 lite';
const SCRIPT = `${BASE_PATH}/engine/stockfish-19-lite-single.js`;

function spawn(): Uci {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
    throw new EngineError('This browser cannot run the engine. Please update it.');
  }
  const worker = new Worker(SCRIPT);
  const uci = new Uci({
    send: (l) => worker.postMessage(l),
    onLine: (cb) => { worker.onmessage = (e) => String(e.data).split('\n').forEach((l) => cb(l.trim())); },
    close: () => worker.terminate(),
  });
  worker.onerror = (e) => { e.preventDefault(); uci.crash('The engine stopped. Check your connection and try again.'); };
  return uci;
}

/** Engines for a full review. Phones get two, desktops three. */
export function createPool(): Pool {
  const { deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number };
  // Each engine holds its own network in memory. A small phone keeps to one, whatever its number of cores.
  const cores = deviceMemory <= 2 ? 1 : navigator.hardwareConcurrency || 2;
  return new Pool(cores >= 8 ? 3 : cores >= 4 ? 2 : 1, spawn);
}

/** One engine for the board, the opponent and the retry exercises. It is started again if it dies. */
let single: { uci: Uci; skill: number; nine: boolean } | null = null;
export async function ask(fen: string, opts: SearchOptions & { skill?: number; /** Chess960, where castling is the king taking its rook. */ nine?: boolean }, signal?: AbortSignal) {
  single ??= { uci: spawn(), skill: 20, nine: false };
  const engine = single, { skill = 20, nine = false, ...search } = opts;
  if (engine.skill !== skill) { engine.skill = skill; void engine.uci.option('Skill Level', skill).catch(() => undefined); }
  if (engine.nine !== nine) { engine.nine = nine; void engine.uci.option('UCI_Chess960', String(nine)).catch(() => undefined); }
  try { return await engine.uci.analyse(fen, search, signal); }
  catch (e) {
    if (!(e instanceof DOMException) && single === engine) { engine.uci.close(); single = null; }
    throw e;
  }
}

/** Rates on the engine that is running already, at full strength. */
export const JUDGE: Analyser = { size: 1, analyse: (fen, opts, signal) => ask(fen, opts, signal) };

export function engineMessage(e: unknown): string {
  return e instanceof EngineError ? e.message : 'The engine could not start. Check your connection and try again.';
}
