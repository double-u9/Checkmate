/** Several engines that share the positions of a review. */
import type { Analyser } from './review.ts';
import { EngineError, type SearchOptions, type Uci } from './uci.ts';

export class Pool implements Analyser {
  size: number;
  private make: () => Uci;
  private engines: Uci[] = [];
  private free: Uci[] = [];
  private waiting: { take: (e: Uci) => void; drop: (e: Error) => void }[] = [];
  private closed = false;
  constructor(size: number, make: () => Uci) { this.size = size; this.make = make; }

  private start() { const e = this.make(); this.engines.push(e); return e; }
  private turn(signal?: AbortSignal): Promise<Uci> {
    return new Promise((take, drop) => {
      const leave = () => { this.waiting = this.waiting.filter((x) => x !== me); drop(new DOMException('Aborted', 'AbortError')); };
      const me = { take: (e: Uci) => { signal?.removeEventListener('abort', leave); take(e); }, drop: (e: Error) => { signal?.removeEventListener('abort', leave); drop(e); } };
      signal?.addEventListener('abort', leave, { once: true });
      this.waiting.push(me);
    });
  }

  async analyse(fen: string, opts: SearchOptions, signal?: AbortSignal) {
    if (this.closed) throw new EngineError('The engine is closed.');
    signal?.throwIfAborted();
    let engine: Uci | undefined = this.free.pop() ?? (this.engines.length < this.size ? this.start() : await this.turn(signal));
    try {
      return await engine.analyse(fen, opts, signal);
    } catch (e) {
      if (!(e instanceof DOMException)) {
        const bad = engine;
        bad.close();
        this.engines = this.engines.filter((x) => x !== bad);
        engine = undefined;
      }
      throw e;
    } finally {
      if (!this.closed) {
        const next = this.waiting.shift();
        if (!next) { if (engine) this.free.push(engine); }
        else try { next.take(engine ?? this.start()); } catch (e) { next.drop(e as Error); }
      }
    }
  }

  /** Ends every engine, and everyone who waits for one. */
  close() {
    this.closed = true;
    const { engines, waiting } = this;
    this.engines = []; this.free = []; this.waiting = [];
    engines.forEach((e) => e.close());
    waiting.forEach((w) => w.drop(new EngineError('The engine is closed.')));
  }
}
