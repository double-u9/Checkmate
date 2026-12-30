'use client';
/** Stockfish in Web Workers. Nothing leaves the device. */
import { Uci, EngineError, type SearchOptions } from '@/core/uci';
import type { Analyser } from '@/core/review';
import type { Analysis } from '@/core/types';

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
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
class Pool implements Analyser {
  size: number;
  private engines: Uci[] = [];
  private free: Uci[] = [];
  private waiting: ((e: Uci) => void)[] = [];
  constructor(size: number) { this.size = size; }

  async analyse(fen: string, opts: SearchOptions, signal?: AbortSignal): Promise<Analysis> {
    let engine = this.free.pop();
    if (!engine && this.engines.length < this.size) { engine = spawn(); this.engines.push(engine); }
    engine ??= await new Promise<Uci>((r) => this.waiting.push(r));
    try {
      return await engine.analyse(fen, opts, signal);
    } catch (e) {
      if (!(e instanceof DOMException)) {
        engine.close();
        this.engines = this.engines.filter((x) => x !== engine);
        engine = undefined;
      }
      throw e;
    } finally {
      if (engine) { const next = this.waiting.shift(); if (next) next(engine); else this.free.push(engine); }
      else if (this.waiting.length) { const fresh = spawn(); this.engines.push(fresh); this.waiting.shift()!(fresh); }
    }
  }

  close() { this.engines.forEach((e) => e.close()); this.engines = []; this.free = []; }
}

export function createPool(): Pool {
  const cores = navigator.hardwareConcurrency || 2;
  return new Pool(cores >= 8 ? 3 : cores >= 4 ? 2 : 1);
}

/** One engine for the board, the opponent and the retry exercises. It is started again if it dies. */
let single: { uci: Uci; skill: number } | null = null;
export async function ask(fen: string, opts: SearchOptions & { skill?: number }, signal?: AbortSignal) {
  single ??= { uci: spawn(), skill: 20 };
  const engine = single, { skill = 20, ...search } = opts;
  if (engine.skill !== skill) { engine.skill = skill; void engine.uci.option('Skill Level', skill).catch(() => undefined); }
  try { return await engine.uci.analyse(fen, search, signal); }
  catch (e) {
    if (!(e instanceof DOMException) && single === engine) { engine.uci.close(); single = null; }
    throw e;
  }
}

export function engineMessage(e: unknown): string {
  return e instanceof EngineError ? e.message : 'The engine could not start. Check your connection and try again.';
}
