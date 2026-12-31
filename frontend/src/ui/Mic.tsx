'use client';
import { Chess } from 'chess.js';
import { Mic, MicOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { heard, type Can } from '@/core/heard';
import { langNow } from '@/i18n';
import { canHear, useMic } from '@/lib/mic';
import { hush, sayAloud } from '@/lib/say';

/** Play by saying the move. It stays on until you press it again, and reads the other side's moves to you. */
export function MicMove({ fen, mine, reply, onMove }: { fen: string; mine: boolean; reply?: string; onMove: (from: string, to: string, promotion?: string) => void }) {
  const [has] = useState(canHear), [on, setOn] = useState(false), [note, setNote] = useState<{ fen: string; text: string } | null>(null);
  const mic = useMic(on && mine, (readings) => {
    const can = new Chess(fen).moves({ verbose: true });
    let many: string[] = [];
    for (const r of readings) {
      const hits = heard(r, can as Can[], langNow());
      if (hits.length === 1) { const m = can.find((x) => x.san === hits[0])!; setNote(null); onMove(m.from, m.to, m.promotion); return; }
      if (hits.length && !many.length) many = hits;
    }
    setNote({ fen, text: many.length ? `More than one fits: ${many.join(', ')}. Say the square it comes from too.` : `Heard “${readings[0].trim()}”. That is not a move here.` });
  });
  useEffect(() => { if (on && mine && reply) sayAloud(reply); }, [on, mine, reply]);
  useEffect(() => hush, []);
  if (!has) return null;
  return (
    <div className="mic-move">
      <button type="button" className="btn" aria-pressed={on} data-live={mic.live || undefined} onClick={() => { mic.clear(); setNote(null); setOn(!on); hush(); }}>{on ? <Mic size={18} /> : <MicOff size={18} />}{on ? 'Listening' : 'Say your moves'}</button>
      {on && <small role="status">{mic.error ?? (note?.fen === fen ? note.text : 'Say it like “knight f3” or “castle”.')}</small>}
      {on && !mic.error && <small className="dim">The browser turns your voice into text. Some browsers send it to their maker for that.</small>}
    </div>
  );
}
