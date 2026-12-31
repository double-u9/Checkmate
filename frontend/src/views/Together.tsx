'use client';
import { Users } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { apart, seat, together, useOnline } from '@/lib/online/online';
import { replay } from '@/lib/online/duel';
import { SAY } from '@/lib/online/table';
import { Piece } from '@/ui/Badge';

/** Both players on the same move of the game they just finished. Whoever steps, the other follows. */
export function Together({ sans, ply, onPly }: { sans: string[]; ply: number; onPly: (p: number) => void }) {
  const { table: t, together: two } = useOnline();
  const same = !!t?.over && !t.watching && t.via === 'checkmate' && two?.key === t.key && two.mine && replay(t.line).history().join() === sans.join();
  const heard = useRef(0), last = useRef<number | null>(null);
  useEffect(() => { if (!same || !two.here || two.at === heard.current) return; heard.current = two.at; if (two.ply !== last.current) { last.current = two.ply; onPly(two.ply); } }, [same, two, onPly]);
  useEffect(() => { if (same && ply !== last.current) { last.current = ply; together(ply); } }, [same, ply]);
  useEffect(() => { if (!same) return; const i = setInterval(() => together(last.current ?? 0), 6_000); return () => clearInterval(i); }, [same]);
  if (!same) return null;
  const foe = t.me === 'w' ? 'b' : 'w', name = t.names[foe].name, word = t.said[foe], said = word && SAY[word[1]];
  return (
    <div className="together" data-here={two.here || undefined}>
      <p role="status"><Users size={18} aria-hidden /><b>{two.here ? `You and ${name}, on the same move` : `Waiting for ${name} to join`}</b><button className="link" onClick={() => { apart(); }}>Go alone</button><a className="link" href="#/online">Back to the table</a></p>
      <div className="together-say">{SAY.map(([man, text], i) => <button key={text} aria-label={text} title={text} onClick={() => seat()?.say?.(i)}><Piece code={t.me === 'w' ? man : man.toLowerCase()} /></button>)}</div>
      {said && <span className="together-shout" key={word[0]} role="status"><i aria-hidden><Piece code={foe === 'w' ? said[0] : said[0].toLowerCase()} /></i>{said[1]}</span>}
    </div>
  );
}
