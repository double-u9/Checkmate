import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Uci } from '../src/core/uci.ts';
import { Pool } from '../src/core/pool.ts';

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

export const pool = (size = 4) => new Pool(size, nodeEngine);
