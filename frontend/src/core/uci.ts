/** Minimal UCI client. The transport is a Web Worker in the browser and a child process in tests. */
import type { Analysis, EngineLine } from './types.ts';

export interface Transport {
  send(line: string): void;
  onLine(cb: (line: string) => void): void;
  close(): void;
}

export interface SearchOptions {
  nodes?: number;
  depth?: number;
  movetime?: number;
  multipv?: number;
  searchmoves?: string[];
  onUpdate?: (a: Analysis) => void;
}

export class EngineError extends Error {}
const CLOSED = 'The engine is closed.';
const aborted = () => new DOMException('Aborted', 'AbortError');

export function parseInfo(line: string): (EngineLine & { index: number }) | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  if (/ (lower|upper)bound /.test(line)) return null;
  const depth = Number(/ depth (\d+)/.exec(line)?.[1] ?? 0);
  const index = Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1);
  const score = / score (cp|mate) (-?\d+)/.exec(line);
  if (!score) return null;
  const pv = line.slice(line.indexOf(' pv ') + 4).trim().split(/\s+/);
  return { index, depth, pv, [score[1]]: Number(score[2]) } as EngineLine & { index: number };
}

/** Collects the lines of one search and keeps the newest pass in which every place was finished at one depth.
 *  A search that is cut off by its node count ends in the middle of a pass. Its last lines mix two depths, so the same
 *  move can stand there twice and the second choice can look better than the first. Moves can only be compared within a pass. */
export class Pass {
  private done: EngineLine[] = [];
  private now: EngineLine[] = [];
  private whole = true;

  add(text: string): boolean {
    const bound = BOUND.test(text), info = parseInfo(bound ? text.replace(BOUND, ' ') : text);
    if (!info) return false;
    const { index, ...line } = info;
    if (index === 1) { this.now = []; this.whole = true; }
    this.now.push(line);
    if (bound || line.depth !== this.now[0].depth) this.whole = false;
    if (!this.whole || this.now.length < this.done.length) return false;
    this.done = this.now.slice();
    return true;
  }
  /** A search too short for one whole pass still says what it has. */
  get lines() { return this.done.length ? this.done : this.now; }
}
const BOUND = / (lower|upper)bound /;

export class Uci {
  private listener: ((line: string) => void) | null = null;
  private ready: Promise<void>;
  private queue: Promise<unknown> = Promise.resolve();
  private multipv = 1;
  private closed = false;
  private fail: ((e: Error) => void) | null = null;
  private transport: Transport;

  constructor(transport: Transport, hashMb = 16) {
    this.transport = transport;
    transport.onLine((l) => this.listener?.(l));
    this.ready = this.ask('uci', 'uciok', 45000)
      .then(() => { transport.send(`setoption name Hash value ${hashMb}`); return this.ask('isready', 'readyok', 45000); });
    this.ready.catch(() => undefined);
  }

  whenReady() { return this.ready; }

  private ask(cmd: string, until: string, timeout: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.closed) return reject(new EngineError(CLOSED));
      const t = setTimeout(() => { this.listener = null; reject(new EngineError('The engine did not start.')); }, timeout);
      this.fail = (e) => { clearTimeout(t); reject(e); };
      this.listener = (l) => { if (l.startsWith(until)) { clearTimeout(t); this.listener = null; this.fail = null; resolve(); } };
      this.transport.send(cmd);
    });
  }

  option(name: string, value: string | number) {
    this.queue = this.queue.catch(() => undefined).then(async () => { await this.ready; this.transport.send(`setoption name ${name} value ${value}`); });
    return this.queue;
  }

  /** Queue a search. Aborting `signal` stops it (or skips it if it has not begun). */
  analyse(fen: string, opts: SearchOptions, signal?: AbortSignal): Promise<Analysis & { bestmove: string }> {
    const run = this.queue.catch(() => undefined).then(async () => {
      if (signal?.aborted) throw aborted();
      await this.ready;
      return this.search(fen, opts, signal);
    });
    this.queue = run;
    return run;
  }

  private search(fen: string, opts: SearchOptions, signal?: AbortSignal) {
    return new Promise<Analysis & { bestmove: string }>((resolve, reject) => {
      if (this.closed) return reject(new EngineError(CLOSED));
      // It may have been cancelled while the engine was starting. A listener added now would never hear of it.
      if (signal?.aborted) return reject(aborted());
      const mpv = opts.multipv ?? 1, pass = new Pass();
      let last = 0;
      const stop = () => this.transport.send('stop');
      signal?.addEventListener('abort', stop, { once: true });
      this.fail = (e) => { signal?.removeEventListener('abort', stop); reject(e); };
      this.listener = (l) => {
        if (l.startsWith('bestmove')) {
          this.listener = null; this.fail = null;
          signal?.removeEventListener('abort', stop);
          if (signal?.aborted) return reject(aborted());
          return resolve({ fen, lines: pass.lines, bestmove: l.split(' ')[1] });
        }
        if (!pass.add(l)) return;
        const now = Date.now();
        if (opts.onUpdate && !signal?.aborted && now - last > 120 && pass.lines.length >= Math.min(mpv, 2)) {
          last = now;
          opts.onUpdate({ fen, lines: pass.lines });
        }
      };
      if (mpv !== this.multipv) { this.transport.send(`setoption name MultiPV value ${mpv}`); this.multipv = mpv; }
      // A search counted in nodes starts from a clean table, so the same game always gets the same review.
      if (opts.nodes) this.transport.send('ucinewgame');
      this.transport.send(`position fen ${fen}`);
      const limit = [
        opts.depth ? `depth ${opts.depth}` : '',
        opts.nodes ? `nodes ${opts.nodes}` : '',
        opts.movetime ? `movetime ${opts.movetime}` : '',
        opts.searchmoves?.length ? `searchmoves ${opts.searchmoves.join(' ')}` : '',
      ].filter(Boolean).join(' ');
      this.transport.send(`go ${limit || 'depth 14'}`);
    });
  }

  /** Called when the transport dies, so that nothing waits for ever. */
  crash(message: string) {
    const { fail } = this;
    this.closed = true; this.listener = null; this.fail = null;
    fail?.(new EngineError(message));
  }

  /** Ends the engine and everything that waits for it. */
  close() { this.crash(CLOSED); this.transport.close(); }
}
