/** Everything Checkmate keeps in this browser, in one file, for another phone or a new browser. */
import { fromPgn, loadGames, storeGames, type Game } from './games.ts';

const PREFIX = 'checkmate.', GAMES = 'checkmate.games.v2';
/** A seat at a table or a sign-in belongs to this browser alone, so it never goes into a file that may be passed on. */
const ours = (k: string) => k.startsWith(PREFIX) && !/online|lichess|token/i.test(k);
interface Backup { app: 'checkmate'; version: 1; savedAt: string; data: Record<string, string> }

export function makeBackup(now = new Date()): string {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (ours(k)) data[k] = localStorage.getItem(k)!; }
  return JSON.stringify({ app: 'checkmate', version: 1, savedAt: now.toISOString(), data } satisfies Backup);
}

/** Adds the games in the file to those already here. Settings and progress come from the file. Nothing is changed when
 *  the file is not a backup. Returns how many games there are afterwards. */
export function readBackup(text: string): number {
  let b: Backup;
  try { b = JSON.parse(text); } catch { throw new Error('This file is not a Checkmate backup.'); }
  if (b?.app !== 'checkmate' || b.version !== 1 || typeof b.data !== 'object' || !b.data) throw new Error('This file is not a Checkmate backup.');
  const games: Game[] = [];
  try {
    for (const g of JSON.parse(b.data[GAMES] ?? '[]') as Game[]) {
      try {
        const fresh = fromPgn(g.pgn), whole = Array.isArray(g.review?.moves) && g.review.moves.length === fresh.plies;
        games.push({ ...fresh, savedAt: Number(g.savedAt) || 0, review: whole ? g.review : undefined });
      } catch { /* a game that cannot be read is left out */ }
    }
  } catch { throw new Error('This file is not a Checkmate backup.'); }
  const mine = loadGames(), all = [...mine, ...games.filter((g) => !mine.some((m) => m.id === g.id))].sort((x, y) => y.savedAt - x.savedAt);
  if (storeGames(all) === 'none') throw new Error('There is no room left in this browser. Remove some games first.');
  try { for (const [k, v] of Object.entries(b.data)) if (ours(k) && k !== GAMES && typeof v === 'string') { JSON.parse(v); localStorage.setItem(k, v); } }
  catch { /* the games matter most, and they are in */ }
  return Math.min(all.length, 40);
}
