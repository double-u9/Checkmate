import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Uci } from '../src/core/uci.ts';
import type { Analyser } from '../src/core/review.ts';

const file = fileURLToPath(new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url));

/** The very same engine file the browser loads, run by Node. */
export function nodeEngine(): Uci {
  const child = spawn(process.execPath, [file]);
  let cb: (l: string) => void = () => undefined;
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    const parts = buf.split(/\r?\n/);
    buf = parts.pop()!;
    parts.forEach((l) => cb(l));
  });
  return new Uci({ send: (l) => child.stdin.write(`${l}\n`), onLine: (f) => { cb = f; }, close: () => child.kill() });
}

export function pool(size = 4): Analyser & { close(): void } {
  const engines = Array.from({ length: size }, nodeEngine);
  const free = [...engines];
  const waiting: ((e: Uci) => void)[] = [];
  return {
    size,
    async analyse(fen, opts, signal) {
      const e = free.pop() ?? await new Promise<Uci>((r) => waiting.push(r));
      try { return await e.analyse(fen, opts, signal); }
      finally { const w = waiting.shift(); if (w) w(e); else free.push(e); }
    },
    close: () => engines.forEach((e) => e.close()),
  };
}
