'use client';
/** A board for other sites: one position or a whole game, with nothing around it. */
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Code2, Copy, Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import { toMoves } from '@/core/review';
import type { GameMove } from '@/core/types';
import { isReady, isRtl, OFFERED, loadLang, setLang, type Lang } from '@/i18n';
import { gameFromCode } from '@/lib/games';
import { useSettings, type BoardTheme } from '@/lib/settings';
import { Board } from '@/ui/Board';
import { Dialog } from '@/ui/Dialog';

const LOOKS: BoardTheme[] = ['red', 'ink', 'paper', 'wine', 'ember', 'print'];
interface Shown { moves: GameMove[]; start: string; names?: string; at: number; back: string }
/** The address says it all: embed / look-side-language / g / game / move, or embed / look-side-language / position. */
function parse(what: string): { look: BoardTheme; flipped: boolean; lang: Lang; shown: Shown | null } {
  const [how = '', ...rest] = what.split('/'), [look, side, lang] = how.split('-');
  const base = { look: LOOKS.includes(look as BoardTheme) ? (look as BoardTheme) : ('red' as BoardTheme), flipped: side === 'b', lang: OFFERED.includes(lang as Lang) ? (lang as Lang) : ('en' as Lang) };
  try {
    if (rest[0] === 'g') {
      const g = gameFromCode(rest[1]), c = new Chess(); c.loadPgn(g.pgn); const moves = toMoves(c);
      return { ...base, shown: { moves, start: moves[0]?.before ?? c.fen(), names: `${g.white} – ${g.black}${/\d/.test(g.result) ? `, ${g.result}` : ''}`, at: Math.max(0, Math.min(moves.length, Number(rest[2]) || 0)), back: `g/${rest[1]}` } };
    }
    const fen = new Chess(decodeURIComponent(rest.join('/'))).fen();
    return { ...base, shown: { moves: [], start: fen, at: 0, back: `board/${encodeURIComponent(fen)}` } };
  } catch { return { ...base, shown: null }; }
}

export function EmbedView({ what }: { what: string }) {
  const [lang] = useState(() => parse(what).lang), [ready, setReady] = useState(() => isReady(lang));
  useEffect(() => { delete document.documentElement.dataset.wait; if (!ready) loadLang(lang).catch(() => undefined).then(() => setReady(true)); }, [lang, ready]);
  return ready ? <EmbedBoard what={what} /> : null;
}

function EmbedBoard({ what }: { what: string }) {
  const [e] = useState(() => { const v = parse(what); setLang(v.lang, 'written'); return v; });
  const [at, setAt] = useState(e.shown?.at ?? 0);
  useEffect(() => { const r = document.documentElement; r.lang = e.lang; r.dir = isRtl(e.lang) ? 'rtl' : 'ltr'; r.dataset.embed = ''; return () => { delete r.dataset.embed; }; }, [e]);
  if (!e.shown) return <main className="embed" data-view="embed"><p role="alert">This board could not be read.</p></main>;
  const { moves, start, names, back } = e.shown, last = at ? moves[at - 1] : null, step = (n: number) => setAt(Math.max(0, Math.min(moves.length, n)));
  return (
    <main className="embed" data-view="embed" onKeyDown={(k) => { if (k.key === 'ArrowLeft') step(at - 1); if (k.key === 'ArrowRight') step(at + 1); }}>
      <Board fen={last?.after ?? start} flipped={e.flipped} look={e.look} last={last} label={names ?? 'Chess board'} />
      <footer>
        {names && <b dir="ltr">{names}</b>}
        {moves.length > 0 && <div className="nav" dir="ltr"><button type="button" onClick={() => step(0)} disabled={!at} aria-label="First move"><ChevronFirst size={20} /></button><button type="button" onClick={() => step(at - 1)} disabled={!at} aria-label="Previous move"><ChevronLeft size={20} /></button>
          <span aria-live="polite">{last ? `${Math.ceil(last.ply / 2)}${last.side === 'w' ? '.' : '…'} ${last.san}` : `0/${moves.length}`}</span>
          <button type="button" onClick={() => step(at + 1)} disabled={at >= moves.length} aria-label="Next move"><ChevronRight size={20} /></button><button type="button" onClick={() => step(moves.length)} disabled={at >= moves.length} aria-label="Last move"><ChevronLast size={20} /></button></div>}
        <a href={`#/${back}`} target="_blank" rel="noopener">Open in Checkmate</a>
      </footer>
    </main>
  );
}

/** The line of code that puts this board on a page. */
export function EmbedMaker({ what, flipped }: { what: string; flipped: boolean }) {
  const { theme, lang } = useSettings(), [open, setOpen] = useState(false), [size, setSize] = useState(420), [turned, setTurned] = useState(flipped), [copied, setCopied] = useState('');
  const src = `#/embed/${theme}-${turned ? 'b' : 'w'}-${lang}/${what}`, game = what.startsWith('g/'), tall = size + (game ? 132 : 56);
  const code = open ? `<iframe src="${location.origin}${location.pathname}${src}" width="${size}" height="${tall}" style="border:0;max-width:100%" title="Checkmate" loading="lazy"></iframe>` : '';
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)}><Code2 size={18} />Put it on a website</button>
      {open && <Dialog title="Put it on a website" onClose={() => setOpen(false)}>
        <div className="embed-maker">
          <p className="dim">Copy the code into the page, where the board should stand. The code holds the whole position, so nothing is stored anywhere.</p>
          <iframe key={src} src={src} title="How it will look" style={{ height: Math.min(330, size) + (game ? 132 : 56), width: Math.min(330, size) }} />
          <div className="row"><div className="seg" role="group" aria-label="Size">{[300, 420, 560].map((n, i) => <button key={n} type="button" aria-pressed={size === n} onClick={() => setSize(n)}>{['Small', 'Medium', 'Large'][i]}</button>)}</div>
            <button type="button" className="btn" aria-pressed={turned} onClick={() => setTurned(!turned)}>Black at the bottom</button></div>
          <textarea readOnly dir="ltr" value={code} rows={4} aria-label="Code" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="btn red" onClick={() => { navigator.clipboard.writeText(code).then(() => setCopied('yes')).catch(() => setCopied('no')); }}>{copied === 'yes' ? <Check size={18} /> : <Copy size={18} />}{copied === 'yes' ? 'Code copied' : 'Copy the code'}</button>
          {copied === 'no' && <p role="alert">This browser blocked copying.</p>}
        </div>
      </Dialog>}
    </>
  );
}
