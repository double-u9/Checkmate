'use client';
import { Row } from '@/ui/Rows';
import { Ways } from '@/ui/Ways';
import { Camera, Eye, FlipVertical2, HardDrive, Images, Lightbulb, ImageUp, RotateCcw, Search, Swords, Trash2, Video, NotebookPen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { fenOf, placementOf, problemWith } from '@/core/position';
import { homography, type Corners } from '@/core/vision';
import { ask as askEngine, BASE_PATH, engineMessage } from '@/lib/engine';
import { keep, recall, useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { addPage, album, dropPage, sharedPictures, thumbOf, type Page } from '@/lib/album';
import { loadPicture, pictureBefore, pictureNow, Scanner, showPicture, type Picture } from '@/lib/scan';
import { Dialog } from '@/ui/Dialog';
import { Frames } from './Frames';
import { MiniBoard } from './MiniBoard';
import { Editor, EMPTY } from '@/ui/Editor';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const CORNER = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

export function ScanView({ shared }: { shared?: boolean }) {
  const [pic, setShown] = useState<Picture | null | undefined>(pictureNow);
  const setPic = useCallback((p: Picture | null) => { showPicture(p); setShown(pictureNow()); }, []);
  const [corners, setCorners] = useKept<Corners | null>('scan:corners', null);
  const [sure, setSure] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [board, setBoard] = useKept('scan:board', { squares: EMPTY, doubt: [] as number[], turn: 'w' as 'w' | 'b', castling: '', flipped: false });
  const scanner = useRef<Scanner | null>(null);
  const latest = useRef(0);
  useEffect(() => () => { latest.current++; scanner.current?.close(); scanner.current = null; }, []);

  const read = useCallback(async (p: Picture, at?: Corners) => {
    const me = ++latest.current;
    setBusy(true); setError('');
    try {
      scanner.current ??= new Scanner();
      const r = await scanner.current.read(p, at);
      if (me !== latest.current) return;
      setCorners(r.corners); if (!at) setSure(r.score > 0.8);
      setBoard((b) => ({ squares: r.reading.squares, doubt: r.reading.doubt, turn: b.turn, castling: placementOf(r.reading.squares) === START ? 'KQkq' : '', flipped: r.reading.flipped }));
    } catch (e) { if (me === latest.current) setError((e as Error).message); }
    if (me === latest.current) setBusy(false);
  }, [setBoard, setCorners]);
  // Someone who left before the reading was done finds it done after coming back.
  const unread = useRef(!corners);
  useEffect(() => {
    let live = true;
    keep('scan:picture', null); // where the picture was kept before it had a place of its own
    void pictureBefore().then((p) => { if (!live) return; setShown((now) => now ?? p); if (p && unread.current) { unread.current = false; void read(p); } });
    return () => { live = false; };
  }, [read]);
  const take = useCallback(async (file?: Blob | null) => {
    if (!file) return;
    setError('');
    try { const p = await loadPicture(file); unread.current = false; setPic(p); setCorners(null); setBoard({ squares: EMPTY, doubt: [], turn: 'w', castling: '', flipped: false }); await read(p); }
    catch (e) { setError((e as Error).message); }
  }, [read, setBoard, setCorners, setPic]);
  // Several pictures at once: each is read in turn and goes into the album.
  const [pages, setPages] = useState<Page[]>(album);
  const [queue, setQueue] = useState<{ done: number; of: number; failed: number } | null>(null);
  const many = useCallback(async (files: Blob[]) => {
    if (files.length < 2) return take(files[0]);
    const me = ++latest.current; let failed = 0; setError('');
    for (const [i, f] of files.entries()) {
      setQueue({ done: i, of: files.length, failed });
      const s = new Scanner();
      try {
        const p = await loadPicture(f), r = await s.read(p), thumb = await thumbOf(p); URL.revokeObjectURL(p.url);
        if (me !== latest.current) return;
        if (r.score < 0.3) failed++;
        else { addPage({ squares: r.reading.squares, doubt: r.reading.doubt, turn: 'w', castling: placementOf(r.reading.squares) === START ? 'KQkq' : '', flipped: r.reading.flipped, thumb }); setPages(album()); }
      } catch { failed++; } finally { s.close(); }
    }
    setQueue(failed ? { done: files.length, of: files.length, failed } : null);
  }, [take]);
  useEffect(() => { if (shared) void sharedPictures().then((f) => { history.replaceState(null, '', '#/scan'); if (f.length) void many(f); }); }, [shared, many]);
  const [filed, setFiled] = useState('');
  const file = async () => {
    if (!pic) return;
    try { const ok = addPage({ ...board, castling: board.castling ?? '', thumb: await thumbOf(pic) }); setPages(album()); setFiled(ok ? JSON.stringify(board.squares) : 'no'); } catch { setFiled('no'); }
  };
  // The engine's answer, drawn over the picture itself.
  const [tip, setTip] = useState<{ key: string; moves: string[]; note?: string } | null>(null);
  const spot = JSON.stringify([board.squares, board.turn, board.castling]);
  const advise = async () => {
    setTip({ key: spot, moves: [], note: 'Thinking…' });
    try { const r = await askEngine(fenOf(board.squares, board.turn, board.castling ?? ''), { nodes: 600_000, multipv: 2 }); setTip((t) => (t?.key === spot ? { key: spot, moves: r.lines.slice(0, 2).map((l) => l.pv[0]) } : t)); }
    catch (e) { setTip({ key: spot, moves: [], note: engineMessage(e) }); }
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [take]);
  const drop = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files], v = f.find((x) => x.type.startsWith('video/')); if (v) setClip(v); else void many(f); },
  };
  // Before the first picture, the app says what happens to it. The choice opens the camera or the pictures from there.
  const [asked, setAsked] = useState<'photo' | 'file' | null>(null);
  const [clip, setClip] = useState<File | null>(null);
  const camera = useRef<HTMLInputElement>(null), gallery = useRef<HTMLInputElement>(null);
  const ask = (which: 'photo' | 'file') => (e: React.MouseEvent) => { if (!recall<boolean>('scan:told')) { e.preventDefault(); setAsked(which); } };
  const pickers = (
    <>
      {asked && (
        <Dialog title="Your picture stays here" onClose={() => setAsked(null)}>
          <ul className="promise">
            <li><Eye size={26} /><span><b>Read on this device</b>Checkmate finds the board in your browser. The picture is not uploaded.</span></li>
            <li><HardDrive size={26} /><span><b>Kept in this browser</b>It stays, so that you can come back to it. Checkmate sends it nowhere.</span></li>
            <li><Trash2 size={26} /><span><b>Gone when you say so</b>Press Remove and it is deleted from this browser.</span></li>
          </ul>
          <div className="row"><button className="btn red" onClick={() => { keep('scan:told', true); const which = asked; setAsked(null); (which === 'photo' ? camera : gallery).current?.click(); }}>{asked === 'photo' ? 'Open the camera' : 'Choose a picture'}</button><button className="btn" onClick={() => setAsked(null)}>Not now</button></div>
        </Dialog>
      )}
      <label className="btn red file"><Camera size={18} />Take a photo<input ref={camera} onClick={ask('photo')} type="file" accept="image/*" capture="environment" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="btn file"><ImageUp size={18} />Choose a picture<input ref={gallery} onClick={ask('file')} type="file" accept="image/*" multiple onChange={(e) => { void many([...(e.target.files ?? [])]); e.target.value = ''; }} /></label>
      <label className="btn file"><Video size={18} />Choose a video<input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) setClip(f); e.target.value = ''; }} /></label>
    </>
  );
  const film = clip && <Frames file={clip} busy={busy} onRead={(b) => void take(b)} onClose={() => setClip(null)} />;

  const shelf = (pages.length > 0 || queue) && (
    <section className="shelf album"><h2>Your album</h2>
      {queue && <p role="status">{queue.done < queue.of ? `Reading picture ${queue.done + 1} of ${queue.of}…` : queue.failed === 1 ? 'No board was found in one picture.' : `No board was found in ${queue.failed} pictures.`}</p>}
      <ul>{pages.map((q) => (
        <li key={q.id}><button type="button" onClick={() => go(`board/${encodeURIComponent(fenOf(q.squares, q.turn, q.castling))}`)} disabled={!!problemWith(q.squares, q.turn)} aria-label={`Open the position of ${new Date(q.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' })}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={q.thumb} alt="" /><MiniBoard fen={`${placementOf(q.squares)} ${q.turn} - - 0 1`} flipped={q.flipped} /></button>
          <span><small dir="ltr">{new Date(q.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' })}</small>
            {(q.doubt.length > 0 || !!problemWith(q.squares, q.turn)) && <button type="button" className="link" onClick={() => go(`board/edit/${encodeURIComponent(fenOf(q.squares, q.turn, q.castling))}`)}>Check it</button>}
            <button type="button" className="icon" aria-label="Remove from the album" onClick={() => { dropPage(q.id); setPages(album()); }}><Trash2 size={16} /></button></span></li>))}</ul>
    </section>
  );

  if (pic === undefined) return null;
  if (!pic) return (
    <>{film}<Ways of="review" now="scan" /><div className="scanner" data-over={over || undefined} {...drop}>
      <div className="scan-text">
        <h1>Picture to position</h1>
        <p className="lead">Show a board. Get it back ready to analyse.</p>
        <div className="row">{pickers}</div>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="dim">Works with screenshots, book diagrams and photos of a screen, even at an angle. For wooden pieces, use the button below.</p>
        <section className="list-of"><h2>A real board or a score sheet?</h2><ul>
          <Row icon="wood" name="Photo of a real board" what="Wooden pieces on a table" href="#/wood" />
          <Row icon="video" name="Follow a real game" what="The camera writes down every move" href="#/follow" />
          <Row icon="notes" name="Read a score sheet" what="The moves that you wrote by hand" href="#/notes" />
        </ul></section>
        <p className="stays"><HardDrive size={18} />Read on this device. Your picture is not uploaded.</p>
      </div>
      <button className="example" onClick={() => fetch(`${BASE_PATH}/data/example.jpg`).then((r) => r.blob()).then(take).catch(() => setError('The example did not load.'))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${BASE_PATH}/data/example.jpg`} alt="Example: a drawn picture of a tilted chess board" />
        <i className="beam" /><span>Try this one</span>
      </button>
    </div>{shelf}</>
  );
  const problem = problemWith(board.squares, board.turn);
  const fen = () => encodeURIComponent(fenOf(board.squares, board.turn, board.castling ?? ''));
  const best = tip?.key === spot && tip.moves[0] ? new Chess(fenOf(board.squares, board.turn, board.castling ?? '')).move(tip.moves[0]).san : '';
  return (
    <>{film}<div className="reader" {...drop}>
      <div className="scan-pic">
        <Picker arrows={tip?.key === spot ? tip.moves : []} flipped={board.flipped} pic={pic} corners={corners} busy={busy} onChange={(c, done) => { setCorners(c); if (done) void read(pic, c); }} />
        <p className={sure ? 'dim' : 'error'} role="status">{busy ? (corners ? 'Reading the pieces…' : 'Looking for the board…') : sure ? 'Grid off? Drag a corner.' : 'The board was hard to find. Drag the four corners onto it.'}</p>
        {tip && <p role="status">{tip.key !== spot ? 'The position changed. Draw it again.' : tip.note ?? <>Best move: <b dir="ltr">{best}</b></>}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn red" disabled={busy || !!problem || (tip?.key === spot && tip.note === 'Thinking…')} onClick={() => void advise()}><Lightbulb size={16} />Draw the best move here</button><label className="btn file"><RotateCcw size={16} />Another picture<input type="file" accept="image/*" multiple onChange={(e) => { void many([...(e.target.files ?? [])]); e.target.value = ''; }} /></label><button className="btn" onClick={() => { latest.current++; setBusy(false); setPic(null); setCorners(null); }}><Trash2 size={16} />Remove</button></div>
      </div>
      <div className="scan-board" aria-busy={busy}>
        <h1 className="status" role="status">{busy ? 'Reading…' : board.doubt.length ? `Check ${board.doubt.length === 1 ? 'the marked square' : `the ${board.doubt.length} marked squares`}` : 'Here is your position'}</h1>
        <Editor squares={board.squares} turn={board.turn} castling={board.castling ?? ''} onCastling={(castling) => setBoard((b) => ({ ...b, castling }))} flipped={board.flipped} doubt={board.doubt}
          onChange={(squares) => setBoard((b) => ({ ...b, squares, doubt: b.doubt.filter((i) => squares[i] === b.squares[i]) }))} onTurn={(turn) => setBoard((b) => ({ ...b, turn }))} />
        <div className="row">
          <button className="btn red" disabled={busy || !!problem} onClick={() => go(`board/${fen()}`)}><Search size={16} />Analyse</button>
          <button className="btn" disabled={busy || !!problem} onClick={() => go(`play/${fen()}`)}><Swords size={16} />Play from here</button>
          <button className="btn" onClick={() => setBoard((b) => ({ ...b, squares: b.squares.slice().reverse(), doubt: b.doubt.map((i) => 63 - i), castling: '', flipped: !b.flipped }))}><FlipVertical2 size={16} />Wrong way round</button>
          <button className="btn" disabled={busy || filed === JSON.stringify(board.squares)} onClick={() => void file()}><Images size={16} />{filed === JSON.stringify(board.squares) ? 'In your album' : 'Keep in the album'}</button>
        </div>
        {filed === 'no' && <p className="error" role="alert">There is no room left in this browser for another picture.</p>}
      </div>
    </div>{shelf}</>
  );
}

/** The picture with four handles. A lens shows what is under the finger. */
export function Picker({ arrows, flipped, pic, corners, busy, onChange, children, rows = 8, cols = 8 }: { rows?: number; cols?: number; children?: React.ReactNode; arrows: string[]; flipped: boolean; pic: Picture; corners: Corners | null; busy: boolean; onChange: (c: Corners, done: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<number | null>(null);
  const place = (e: React.PointerEvent, i: number) => {
    const r = box.current!.getBoundingClientRect(), x = Math.min(pic.w, Math.max(0, ((e.clientX - r.left) / r.width) * pic.w)), y = Math.min(pic.h, Math.max(0, ((e.clientY - r.top) / r.height) * pic.h));
    return corners!.map((p, j) => (i === j ? [x, y] : p)) as Corners;
  };
  const nudge = (e: React.KeyboardEvent, i: number) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
    e.preventDefault(); const k = e.shiftKey ? 20 : 4;
    onChange(corners!.map((p, j) => (i === j ? [p[0] + d[0] * k, p[1] + d[1] * k] : p)) as Corners, true);
  };
  const map = corners && homography(corners);
  const line = (a: [number, number], b: [number, number]) => `M${map!(...a).join(' ')}L${map!(...b).join(' ')}`;
  const grid = map ? Array.from({ length: cols + 1 }, (_, i) => line([i / cols, 0], [i / cols, 1])).join('') + Array.from({ length: rows + 1 }, (_, i) => line([0, i / rows], [1, i / rows])).join('') : '';
  // An arrow lies on the board in the picture, so it leans with it.
  const arrow = (uci: string) => {
    const spot = (s: string): [number, number] => { const x = s.charCodeAt(0) - 96.5, y = 8.5 - Number(s[1]); return flipped ? [8 - x, 8 - y] : [x, y]; };
    const [ax, ay] = spot(uci.slice(0, 2)), [bx, by] = spot(uci.slice(2, 4)), n = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / n, dy = (by - ay) / n, hx = bx - dx * 0.42, hy = by - dy * 0.42;
    return [[ax + dx * 0.3 - dy * 0.09, ay + dy * 0.3 + dx * 0.09], [hx - dy * 0.09, hy + dx * 0.09], [hx - dy * 0.27, hy + dx * 0.27], [bx, by], [hx + dy * 0.27, hy - dx * 0.27], [hx + dy * 0.09, hy - dx * 0.09], [ax + dx * 0.3 + dy * 0.09, ay + dy * 0.3 - dx * 0.09]].map(([x, y]) => map!(x / 8, y / 8).join(',')).join(' ');
  };
  return (
    <div className="picker" ref={box} style={{ aspectRatio: `${pic.w} / ${pic.h}`, '--ratio': pic.w / pic.h } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pic.url} alt="Your picture" draggable={false} />
      {busy && !corners && <i className="beam" />}
      {corners && <svg viewBox={`0 0 ${pic.w} ${pic.h}`} aria-hidden="true"><path d={grid} /><polygon points={corners.join(' ')} />{arrows.map((m, i) => <polygon key={m} className="hint-arrow" data-second={i > 0 || undefined} points={arrow(m)} />)}</svg>}
      {corners?.map((p, i) => (
        <button key={i} type="button" className="corner" aria-label={`${CORNER[i]} corner. Arrow keys move it`} style={{ left: `${(p[0] / pic.w) * 100}%`, top: `${(p[1] / pic.h) * 100}%` }}
          onKeyDown={(e) => nudge(e, i)}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(i); }}
          onPointerMove={(e) => held === i && onChange(place(e, i), false)}
          onPointerUp={(e) => { if (held === i) { setHeld(null); onChange(place(e, i), true); } }} onPointerCancel={() => setHeld(null)} />
      ))}
      {children}
      {held !== null && corners && <i className="lens" data-side={corners[held][0] < pic.w / 2 ? 'r' : 'l'} style={{ backgroundImage: `url(${pic.url})`, backgroundSize: `${pic.w}px auto`, backgroundPosition: `${60 - corners[held][0]}px ${60 - corners[held][1]}px` }} />}
    </div>
  );
}
