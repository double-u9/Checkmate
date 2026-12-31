'use client';
import { Camera, Eye, FlipVertical2, HardDrive, ImageUp, RotateCcw, Search, Swords, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fenOf, placementOf, problemWith } from '@/core/position';
import { homography, type Corners } from '@/core/vision';
import { BASE_PATH } from '@/lib/engine';
import { keep, recall, useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { loadPicture, pictureBefore, pictureNow, Scanner, showPicture, type Picture } from '@/lib/scan';
import { Dialog } from '@/ui/Dialog';
import { Editor, EMPTY } from '@/ui/Editor';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const CORNER = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

export function ScanView() {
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
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [take]);
  const drop = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); }, onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); },
  };
  // Before the first picture, the app says what happens to it. The choice opens the camera or the pictures from there.
  const [asked, setAsked] = useState<'photo' | 'file' | null>(null);
  const camera = useRef<HTMLInputElement>(null), album = useRef<HTMLInputElement>(null);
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
          <div className="row"><button className="btn red" onClick={() => { keep('scan:told', true); const which = asked; setAsked(null); (which === 'photo' ? camera : album).current?.click(); }}>{asked === 'photo' ? 'Open the camera' : 'Choose a picture'}</button><button className="btn" onClick={() => setAsked(null)}>Not now</button></div>
        </Dialog>
      )}
      <label className="btn red file"><Camera size={18} />Take a photo<input ref={camera} onClick={ask('photo')} type="file" accept="image/*" capture="environment" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="btn file"><ImageUp size={18} />Choose a picture<input ref={album} onClick={ask('file')} type="file" accept="image/*" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} /></label>
    </>
  );

  if (pic === undefined) return null;
  if (!pic) return (
    <div className="scanner" data-over={over || undefined} {...drop}>
      <div className="scan-text">
        <h1>Picture to position</h1>
        <p className="lead">Show a board. Get it back ready to analyse.</p>
        <div className="row">{pickers}</div>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="dim">Works with screenshots, book diagrams and photos of a screen, even at an angle. It cannot read wooden pieces on a table yet.</p>
        <p className="stays"><HardDrive size={18} />Read on this device. Your picture is not uploaded.</p>
      </div>
      <button className="example" onClick={() => fetch(`${BASE_PATH}/data/example.jpg`).then((r) => r.blob()).then(take).catch(() => setError('The example did not load.'))}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${BASE_PATH}/data/example.jpg`} alt="Example: a drawn picture of a tilted chess board" />
        <i className="beam" /><span>Try this one</span>
      </button>
    </div>
  );
  const problem = problemWith(board.squares, board.turn);
  const fen = () => encodeURIComponent(fenOf(board.squares, board.turn, board.castling ?? ''));
  return (
    <div className="reader" {...drop}>
      <div className="scan-pic">
        <Picker pic={pic} corners={corners} busy={busy} onChange={(c, done) => { setCorners(c); if (done) void read(pic, c); }} />
        <p className={sure ? 'dim' : 'error'} role="status">{busy ? (corners ? 'Reading the pieces…' : 'Looking for the board…') : sure ? 'Grid off? Drag a corner.' : 'The board was hard to find. Drag the four corners onto it.'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><label className="btn file"><RotateCcw size={16} />Another picture<input type="file" accept="image/*" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} /></label><button className="btn" onClick={() => { latest.current++; setBusy(false); setPic(null); setCorners(null); }}><Trash2 size={16} />Remove</button></div>
      </div>
      <div className="scan-board" aria-busy={busy}>
        <h1 className="status" role="status">{busy ? 'Reading…' : board.doubt.length ? `Check ${board.doubt.length === 1 ? 'the marked square' : `the ${board.doubt.length} marked squares`}` : 'Here is your position'}</h1>
        <Editor squares={board.squares} turn={board.turn} castling={board.castling ?? ''} onCastling={(castling) => setBoard((b) => ({ ...b, castling }))} flipped={board.flipped} doubt={board.doubt}
          onChange={(squares) => setBoard((b) => ({ ...b, squares, doubt: b.doubt.filter((i) => squares[i] === b.squares[i]) }))} onTurn={(turn) => setBoard((b) => ({ ...b, turn }))} />
        <div className="row">
          <button className="btn red" disabled={busy || !!problem} onClick={() => go(`board/${fen()}`)}><Search size={16} />Analyse</button>
          <button className="btn" disabled={busy || !!problem} onClick={() => go(`play/${fen()}`)}><Swords size={16} />Play from here</button>
          <button className="btn" onClick={() => setBoard((b) => ({ ...b, squares: b.squares.slice().reverse(), doubt: b.doubt.map((i) => 63 - i), castling: '', flipped: !b.flipped }))}><FlipVertical2 size={16} />Wrong way round</button>
        </div>
      </div>
    </div>
  );
}

/** The picture with four handles. A lens shows what is under the finger. */
function Picker({ pic, corners, busy, onChange }: { pic: Picture; corners: Corners | null; busy: boolean; onChange: (c: Corners, done: boolean) => void }) {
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
  const grid = map ? Array.from({ length: 9 }, (_, i) => line([i / 8, 0], [i / 8, 1]) + line([0, i / 8], [1, i / 8])).join('') : '';
  return (
    <div className="picker" ref={box} style={{ aspectRatio: `${pic.w} / ${pic.h}`, '--ratio': pic.w / pic.h } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pic.url} alt="Your picture" draggable={false} />
      {busy && !corners && <i className="beam" />}
      {corners && <svg viewBox={`0 0 ${pic.w} ${pic.h}`} aria-hidden="true"><path d={grid} /><polygon points={corners.join(' ')} /></svg>}
      {corners?.map((p, i) => (
        <button key={i} type="button" className="corner" aria-label={`${CORNER[i]} corner. Arrow keys move it`} style={{ left: `${(p[0] / pic.w) * 100}%`, top: `${(p[1] / pic.h) * 100}%` }}
          onKeyDown={(e) => nudge(e, i)}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(i); }}
          onPointerMove={(e) => held === i && onChange(place(e, i), false)}
          onPointerUp={(e) => { if (held === i) { setHeld(null); onChange(place(e, i), true); } }} onPointerCancel={() => setHeld(null)} />
      ))}
      {held !== null && corners && <i className="lens" data-side={corners[held][0] < pic.w / 2 ? 'r' : 'l'} style={{ backgroundImage: `url(${pic.url})`, backgroundSize: `${pic.w}px auto`, backgroundPosition: `${60 - corners[held][0]}px ${60 - corners[held][1]}px` }} />}
    </div>
  );
}
