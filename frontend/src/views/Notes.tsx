'use client';
/** A photo of a score sheet. The app reads each move, and the person looks at the ones it doubts. */
import { Camera, Check, ChevronLeft, ChevronRight, Flag, HardDrive, ImageUp, Minus, PenLine, Plus, ScanLine, SkipForward, Swords, Trash2 } from 'lucide-react';
import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cellsOf, countRows, cutOut, loadSigns, rank, Reader, readSheet, type Cell } from '@/core/sheet';
import { homography, toGray, type Corners, type Gray } from '@/core/vision';
import { START } from '@/core/watch';
import { BASE_PATH } from '@/lib/engine';
import { fromPgn } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { loadPicture, type Picture } from '@/lib/scan';
import { cueFor, play } from '@/lib/sound';
import { Board } from '@/ui/Board';
import { open } from './Bring';
import { Picker } from './Scan';

type Page = Picture & { gray: Gray };
/** A cell, and where it lies in its picture, so that it can be shown again. */
interface Line { cell: Cell; page: Page; corners: Corners; row: number; rows: number; side: number }
interface Kept { sans: string[]; sure: boolean[]; told: [number, string][]; white: string; black: string; result: string }
const NONE: Kept = { sans: [], sure: [], told: [], white: '', black: '', result: '*' };
/** The pictures and the writing are held while another section is open. After that only the moves are left. */
const held: { page: Page | null; lines: Line[]; reader: Reader | null } = { page: null, lines: [], reader: null };
const forget = () => { for (const u of new Set([held.page?.url, ...held.lines.map((l) => l.page.url)])) if (u) URL.revokeObjectURL(u); held.page = null; held.lines = []; held.reader?.reset([]); };
const getReader = async () => (held.reader ??= new Reader(loadSigns(await fetch(`${BASE_PATH}/data/signs.bin`).then((r) => { if (!r.ok) throw new Error(); return r.arrayBuffer(); }))));
const inside = (w: number, h: number): Corners => [[w * 0.12, h * 0.2], [w * 0.88, h * 0.2], [w * 0.88, h * 0.9], [w * 0.12, h * 0.9]];
const RESULTS = ['1-0', '1/2-1/2', '0-1', '*'];

/** One cell of the sheet, cut out of the picture and laid flat. */
function Slip({ line }: { line: Line }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, w = 704, h = 224, x = c.getContext('2d')!, img = x.createImageData(w, h), g = cutOut(line.page.gray, homography(line.corners), (line.row - 0.12) / line.rows, line.side / 2, 1.24 / line.rows, 0.5, w, h);
    let low = 255, high = 0; for (const v of g.data) { low = Math.min(low, v); high = Math.max(high, v); }
    // The ink is made as dark and the paper as light as the picture allows.
    const k = 235 / Math.max(40, high - low); for (let i = 0; i < g.data.length; i++) { const v = Math.max(0, Math.min(255, 255 - (high - g.data[i]) * k)); img.data.set([v, v * 0.985, v * 0.95, 255], i * 4); }
    x.putImageData(img, 0, 0);
  }, [line]);
  return <canvas ref={ref} className="slip" width={704} height={224} role="img" aria-label="This move on your sheet" />;
}

export function NotesView() {
  const [kept, setKept] = useKept<Kept>('notes', NONE), [page, setPage] = useState<Page | null>(held.page), [lines, setLines] = useState<Line[]>(held.lines);
  const [stage, setStage] = useState<'start' | 'table' | 'moves'>(kept.sans.length ? 'moves' : 'start'), [corners, setCorners] = useState<Corners | null>(page ? inside(page.w, page.h) : null), [rows, setRows] = useState(25), [counted, setCounted] = useState(false);
  const [at, setAt] = useState(() => { const d = kept.sure.indexOf(false); return d < 0 ? kept.sans.length : d; }), [step, setStep] = useState<number | null>(null), [error, setError] = useState(''), job = useRef(0), list = useRef<HTMLOListElement>(null);
  useEffect(() => () => { job.current++; }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [stage]);

  /** Reads everything from `start` on. What was confirmed stays. */
  const read = useCallback(async (now: Line[], base: Kept, start: number, look: number) => {
    const me = ++job.current; let rest = performance.now(); setStep(start); setError('');
    const pause = async (i: number) => { if (performance.now() - rest > 40) { setStep(i); await new Promise((ok) => setTimeout(ok)); rest = performance.now(); } return me === job.current; };
    const reader = await getReader().catch(() => null); if (me !== job.current) return;
    if (!reader) { setStep(null); setStage('table'); setError('The reader could not be fetched. Check your connection and try again.'); return; }
    const got = await readSheet(reader, now.map((l) => l.cell), base.sans.slice(0, start), pause, new Map(base.told));
    if (!got || me !== job.current) return;
    const sans = [...base.sans.slice(0, start), ...got.map((r) => r.san)], sure = [...base.sure.slice(0, start), ...got.map((r) => r.sure)];
    setStep(null); setKept({ ...base, sans, sure, told: base.told.filter(([i, s]) => sans[i] === s) });
    const next = sure.indexOf(false, look); setAt(next >= 0 ? next : sure.includes(false) ? sure.indexOf(false) : sans.length);
    if (!sans.length) setError('No move could be read. Check that the lines lie on the rows, then try again.');
  }, [setKept]);

  const take = async (file?: Blob | null) => {
    if (!file) return;
    const me = ++job.current; setError('');
    try {
      const p = await loadPicture(file, 2400); if (me !== job.current) return;
      const gray = toGray(p.rgba!, p.w, p.h); for (let i = 0; i < gray.data.length; i++) gray.data[i] *= 255;
      const s: Page = { url: p.url, w: p.w, h: p.h, gray }; held.page = s; setPage(s); setStage('table'); setCorners(inside(s.w, s.h)); setCounted(false);
    } catch (e) { if (me === job.current) setError((e as Error).message); }
  };
  const mark = (c: Corners, done: boolean) => { setCorners(c); if (!done || !page) return; const n = countRows(page.gray, c); if (n) { setRows(n); setCounted(true); } };
  const start = () => {
    if (!page || !corners) return;
    const more: Line[] = cellsOf(page.gray, corners, rows).map((cell, i) => ({ cell, page, corners, rows, row: i >> 1, side: i % 2 }));
    // The empty rows below the last move of one part are not a gap in the game.
    const old = lines.slice(0, kept.sans.length), all = [...old, ...more]; let end = all.length; while (end > old.length && !all[end - 1].cell.cuts.length) end--;
    if (end === old.length) { setError('There is no writing between these lines. Drag the corners onto the columns with the moves.'); return; }
    held.lines = all.slice(0, end); setLines(held.lines); setStage('moves'); void read(held.lines, kept, old.length, old.length);
  };
  /** The next two columns are most often beside the ones that were read. */
  const onward = () => {
    setError(''); setStage('table'); if (!kept.sans.length || !page || !corners || lines[lines.length - 1]?.page !== page) return;
    const [a, b, c, d] = corners, top = [(b[0] - a[0]) * 1.14, (b[1] - a[1]) * 1.14], low = [(c[0] - d[0]) * 1.14, (c[1] - d[1]) * 1.14], next: Corners = [[a[0] + top[0], a[1] + top[1]], [b[0] + top[0], b[1] + top[1]], [c[0] + low[0], c[1] + low[1]], [d[0] + low[0], d[1] + low[1]]];
    if (next.every(([x, y]) => x >= 0 && y >= 0 && x <= page.w && y <= page.h)) setCorners(next);
  };
  const remove = () => { job.current++; forget(); setPage(null); setLines([]); setKept(NONE); setCorners(null); setStep(null); setError(''); setAt(0); setStage('start'); };

  const before = useMemo(() => kept.sans.slice(0, at), [kept.sans, at]);
  const pos = useMemo(() => { const g = new Chess(); for (const s of before) g.move(s); const san = kept.sans[before.length], m = san ? g.move(san) : null; if (m) g.undo(); const h = g.history({ verbose: true }).pop(); return { fen: g.fen(), turn: g.turn(), over: g.isGameOver(), arrow: m ? { from: m.from, to: m.to, kind: 'play' as const } : null, last: h ? { from: h.from, to: h.to } : null }; }, [before, kept.sans]);
  const line = lines[at], busy = step !== null, done = at >= kept.sans.length, now = kept.sans[at];
  const like = useMemo(() => { if (pos.over || (!line && !now)) return []; const all = line && held.reader ? rank(held.reader, line.cell, before) : []; return [...(now ? [now] : []), ...all.filter((s) => s !== now)].slice(0, 9); }, [line, before, now, pos.over]);
  const doubts = kept.sure.filter((s) => !s).length, left = done && !!line && !pos.over;
  useEffect(() => { const c = list.current?.querySelector('[aria-current]') as HTMLElement | null; if (c && list.current) list.current.scrollTop = c.offsetTop - list.current.clientHeight / 2; }, [at, kept.sans]);

  const say = (san: string) => {
    play(cueFor(san)); const told = [...kept.told.filter(([i]) => i !== at), [at, san] as [number, string]];
    if (line) held.reader?.learn(line.cell, san);
    if (!line && at === kept.sans.length - 1) { setKept({ ...kept, sans: [...before, san], sure: [...kept.sure.slice(0, at), true], told }); setAt(at + 1); return; }
    // Without the picture there is nothing left to read, so only moves that still fit stay.
    if (!line) { const g = new Chess(); for (const s of before) g.move(s); g.move(san); const sans = [...before, san], sure = [...kept.sure.slice(0, at), true]; for (let i = at + 1; i < kept.sans.length; i++) { try { g.move(kept.sans[i]); } catch { break; } sans.push(kept.sans[i]); sure.push(kept.sure[i]); } setKept({ ...kept, sans, sure, told }); const d = sure.indexOf(false, at); setAt(d < 0 ? sans.length : d); return; }
    void read(lines, { ...kept, sans: [...before, san], sure: [...kept.sure.slice(0, at), true], told }, at + 1, at + 1);
  };
  const byHand = (from: string, to: string, promotion?: string) => { const g = new Chess(pos.fen); try { say(g.move({ from, to, promotion }).san); } catch { /* The board only offers legal moves. */ } };
  const cut = (next: Line[]) => { held.lines = next; setLines(next); };
  const skip = () => { const next = [...lines.slice(0, at), ...lines.slice(at + 1)]; cut(next); void read(next, { ...kept, sans: before, sure: kept.sure.slice(0, at), told: kept.told.filter(([i]) => i < at) }, at, at); };
  const stop = () => { job.current++; setStep(null); cut(lines.slice(0, at)); setKept({ ...kept, sans: before, sure: kept.sure.slice(0, at), told: kept.told.filter(([i]) => i < at) }); };
  const review = () => {
    const g = new Chess(); for (const s of kept.sans) g.move(s);
    g.setHeader('Event', 'Game from a score sheet'); g.setHeader('White', kept.white.trim() || 'White'); g.setHeader('Black', kept.black.trim() || 'Black'); g.setHeader('Result', g.isCheckmate() ? (g.turn() === 'b' ? '1-0' : '0-1') : g.isDraw() ? '1/2-1/2' : kept.result);
    open(fromPgn(g.pgn()));
  };
  const pickers = (red: boolean) => (
    <><label className={red ? 'btn red file' : 'btn file'}><Camera size={18} />Take a photo<input type="file" accept="image/*" capture="environment" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="btn file"><ImageUp size={18} />Choose a picture<input type="file" accept="image/*" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label></>
  );

  if (stage === 'start' || (stage === 'table' && !page)) return (
    <div className="follow"><div className="follow-intro">
      <h1>A photo of a score sheet</h1>
      <p className="lead">Take a photo of the moves you wrote during a game. Get the game back, ready to review.</p>
      <div className="row">{pickers(true)}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="promise">
        <li><ScanLine size={26} /><span><b>The rules help it read</b>Every word is compared with the moves that are legal there, and later moves mend earlier ones.</span></li>
        <li><PenLine size={26} /><span><b>It learns your hand</b>You look only at the moves it doubts. Each one you confirm shows it how you write.</span></li>
        <li><HardDrive size={26} /><span><b>Read on this device</b>Your photo is not uploaded, and it is not kept after you close the app.</span></li>
      </ul>
      <p className="dim">It reads moves written with the letters K, Q, R, B and N. It was tested on made-up handwriting only, so check the result.</p>
    </div></div>
  );
  if (stage === 'table') return (
    <div className="follow" data-stage="corners">
      <Picker arrows={[]} flipped={false} rows={rows} cols={2} pic={page!} corners={corners} busy={false} onChange={mark} />
      <div className="follow-text">
        <h1 className="status">Mark the two columns of moves</h1>
        <p>Drag the corners onto the columns of White and Black, without the move numbers. Each row of the sheet belongs between two lines.</p>
        <div className="row sheets-rows"><button type="button" className="btn" aria-label="One row less" disabled={rows < 2} onClick={() => setRows(rows - 1)}><Minus size={18} /></button><b role="status">{`${rows} rows`}</b><button type="button" className="btn" aria-label="One row more" disabled={rows > 79} onClick={() => setRows(rows + 1)}><Plus size={18} /></button></div>
        {counted && <p className="dim">The rows were counted from the printed lines.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn red big" onClick={start}>Read the moves<ChevronRight size={20} /></button>{kept.sans.length > 0 ? <button className="btn" onClick={() => { setError(''); setStage('moves'); }}>Back to the moves</button> : <button className="btn" onClick={remove}>New picture</button>}</div>
      </div>
    </div>
  );
  const no = Math.floor(at / 2) + 1, side = at % 2 ? 'Black' : 'White';
  return (
    <div className="sheets">
      <div className="sheets-ask">
        <h1 className="status" role="status">{busy ? `Reading move ${Math.floor((step ?? 0) / 2) + 1}…` : left ? 'Which move is this?' : done ? (doubts ? 'Look at the marked moves' : 'Every move is read') : kept.sure[at] ? `Move ${no}, ${side}` : 'Is this the move?'}</h1>
        <p className="dim">{busy ? 'Later moves can change what an earlier word means.' : done && !left ? `${kept.sans.length} moves` : kept.sure[at] && !left ? '' : `Move ${no}, ${side}.`}{!busy && (left || !done) && ' '}{!busy && (left ? 'The reading stopped here. Choose the move or play it on the board.' : !done && (doubts === 0 ? 'Nothing left to check.' : doubts === 1 ? 'One move to check.' : `${doubts} moves to check.`))}</p>
        {done && !left && kept.sans.length > 0 && <div className="row"><button className="btn red big" onClick={review}><Swords size={18} />Review this game</button></div>}
        {line ? <Slip line={line} /> : !done && <p className="dim">The photo is gone, so this move can only be played again on the board.</p>}
        {!busy && like.length > 0 && <div className="sheets-like" dir="ltr">{like.map((s) => <button key={s} type="button" data-now={s === now || undefined} onClick={() => say(s)}>{s === now && <Check size={16} />}{s}</button>)}</div>}
        {!busy && line && <div className="row"><button type="button" className="btn" onClick={skip}><SkipForward size={16} />Skip this cell</button><button type="button" className="btn" onClick={stop}><Flag size={16} />The game ended before this</button></div>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="sheets-board"><Board fen={pos.fen} movable={busy || pos.over ? null : pos.turn} onMove={byHand} last={pos.last} arrows={pos.arrow ? [pos.arrow] : []} label="The position before this move. Play another move if the reading is wrong" /></div>
      <div className="sheets-text">
        <div className="sheets-list"><button type="button" className="icon" aria-label="Previous move" disabled={busy || at === 0} onClick={() => setAt(at - 1)}><ChevronLeft size={20} /></button>
          <ol ref={list} dir="ltr">{kept.sans.map((s, i) => <li key={i}>{i % 2 === 0 && <small>{i / 2 + 1}.</small>}<button type="button" data-doubt={!kept.sure[i] || undefined} aria-current={i === at ? 'step' : undefined} disabled={busy} onClick={() => setAt(i)}>{s}{!kept.sure[i] && <span className="sr">To check</span>}</button></li>)}</ol>
          <button type="button" className="icon" aria-label="Next move" disabled={busy || done} onClick={() => setAt(at + 1)}><ChevronRight size={20} /></button></div>
        <div className="sheets-names"><label>White<input value={kept.white} maxLength={40} onChange={(e) => setKept({ ...kept, white: e.target.value })} /></label><label>Black<input value={kept.black} maxLength={40} onChange={(e) => setKept({ ...kept, black: e.target.value })} /></label></div>
        <div className="seg" role="group" aria-label="Result" dir="ltr">{RESULTS.map((r) => <button key={r} type="button" aria-pressed={kept.result === r} aria-label={r === '*' ? 'No result written' : undefined} onClick={() => setKept({ ...kept, result: r })}>{r === '1/2-1/2' ? '½-½' : r === '*' ? '?' : r}</button>)}</div>
        <div className="row">{!(done && !left) && <button className="btn red" disabled={busy || !kept.sans.length} onClick={review}><Swords size={16} />Review this game</button>}<button className="btn" disabled={busy || !page} onClick={onward}><ScanLine size={16} />{kept.sans.length ? 'Read the next columns' : 'Back to the corners'}</button></div>
        <div className="row">{pickers(false)}<button className="btn" onClick={remove}><Trash2 size={16} />Start again</button></div>
        <p className="dim">A picture you add here continues the same game.</p>
      </div>
    </div>
  );
}
