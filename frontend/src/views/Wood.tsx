'use client';
/** One photo of a real board. The app finds the board, sees where white and black pieces stand, and the person names them. */
import { Camera, ChevronRight, HardDrive, ImageUp, Pencil, RotateCw, ScanLine, Search, Swords, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { name, PIECE_NAME } from '@/core/board';
import { fenOf, placementOf, problemWith } from '@/core/position';
import { firstNames, type Man, type Taken } from '@/core/still';
import { homography, type Corners } from '@/core/vision';
import { stands, turned } from '@/core/watch';
import { useKept } from '@/lib/keep';
import { go } from '@/lib/route';
import { loadPicture, type Picture } from '@/lib/scan';
import { play } from '@/lib/sound';
import { Piece } from '@/ui/Badge';
import { Board } from '@/ui/Board';
import { Picker } from './Scan';

type Shot = Picture & { data: ImageData };
interface Kept { corners: Corners; turn: number; men: Taken[]; w: number; h: number; to: 'w' | 'b' }
type Ask = { fen: null } | { read: { corners: Corners; turn?: number } };
/** The picture is held while another section is open. After that only the position is left. */
let last: Shot | null = null;
const HOME = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

function useReader() {
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  return <T,>(d: ImageData, ask: Ask) => new Promise<T | null>((ok) => {
    worker.current?.terminate();
    const w = worker.current = new Worker(new URL('../lib/watch.worker.ts', import.meta.url), { type: 'module' }), end = (r: T | null) => { w.terminate(); ok(r); };
    w.onmessage = ({ data }) => end(data); w.onerror = () => end(null);
    const rgba = d.data.slice().buffer; w.postMessage({ rgba, w: d.width, h: d.height, ...ask }, [rgba]);
  });
}
async function shotOf(file: Blob): Promise<Shot> {
  const big = await loadPicture(file), k = Math.min(1, 960 / Math.max(big.w, big.h)), w = Math.round(big.w * k), h = Math.round(big.h * k);
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!, img = await createImageBitmap(big.blob!); c.width = w; c.height = h;
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close();
  return { url: big.url, blob: big.blob, w, h, data: x.getImageData(0, 0, w, h) };
}
const around = (w: number, h: number): Corners => { const s = Math.min(w, h) * 0.36, x = w / 2, y = h / 2; return [[x - s * 0.8, y - s * 0.8], [x + s * 0.8, y - s * 0.8], [x + s, y + s * 0.8], [x - s, y + s * 0.8]]; };
const TOOLS = ['k', 'q', 'r', 'b', 'n', 'p'] as const;

export function WoodView() {
  const [kept, setKept] = useKept<Kept | null>('wood', null), [shot, setShot] = useState<Shot | null>(last), [stage, setStage] = useState<'start' | 'corners' | 'names'>(kept?.men.length ? 'names' : 'start');
  const [corners, setCorners] = useState<Corners | null>(kept?.corners ?? null), [turn, setTurn] = useState<number | undefined>(kept?.turn), [found, setFound] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [tool, setTool] = useState<string>('k'), [hint, setHint] = useState(''), reader = useReader(), job = useRef(0);
  useEffect(() => () => { job.current++; }, []);

  const read = async (s: Shot, c: Corners, way?: number) => {
    const me = ++job.current; setBusy(true); setError('');
    const r = await reader<{ turn: number; men: Man[] }>(s.data, { read: { corners: c, turn: way } }); if (me !== job.current) return;
    setBusy(false);
    if (!r) { setError('The picture could not be read. Try another one.'); return; }
    setTurn(r.turn); setKept({ corners: c, turn: r.turn, men: firstNames(r.men), w: s.w, h: s.h, to: 'w' });
  };
  const take = async (file?: Blob | null) => {
    if (!file) return;
    const me = ++job.current; setError(''); setBusy(true);
    try {
      const s = await shotOf(file); if (me !== job.current) return;
      if (last) URL.revokeObjectURL(last.url); last = s; setShot(s); setCorners(null); setTurn(undefined); setKept(null); setStage('corners');
      const c = await reader<Corners>(s.data, { fen: null }); if (me !== job.current) return;
      setFound(!!c); setCorners(c ?? around(s.w, s.h)); if (c) await read(s, c); else setBusy(false);
    } catch (e) { if (me === job.current) { setBusy(false); setError((e as Error).message); } }
  };
  const remove = () => { job.current++; if (last) URL.revokeObjectURL(last.url); last = null; setShot(null); setKept(null); setCorners(null); setTurn(undefined); setBusy(false); setError(''); setStage('start'); };
  const spin = () => { if (!kept || !shot) return; void read(shot, kept.corners, (kept.turn + 1) % 4); };

  const men = useMemo(() => kept?.men ?? [], [kept]);
  const squares = useMemo(() => { const b = Array(64).fill('') as string[]; for (const m of men) b[m.square] = m.code; return b; }, [men]);
  const problem = problemWith(squares, kept?.to ?? 'w'), missing = !squares.includes('K') ? 'K' : !squares.includes('k') ? 'k' : '', doubt = men.filter((m) => !m.sure);
  const change = (next: Taken[]) => { setKept((k) => (k ? { ...k, men: next } : k)); play('move'); };
  const tap = (s: number) => {
    const m = men.find((x) => x.square === s), rest = men.filter((x) => x.square !== s); setHint('');
    if (tool === 'empty') { if (m) change(rest); return; }
    if (tool === 'white' || tool === 'black') { const kind = m?.code ?? (s < 8 || s > 55 ? 'r' : 'p'); change([...rest, { square: s, sure: true, code: tool === 'white' ? kind.toUpperCase() : kind.toLowerCase() }]); return; }
    if (!m) { setHint('This square is empty. Choose White or Black first to put a piece here.'); return; }
    const code = m.code < 'a' ? tool.toUpperCase() : tool;
    // A side has one king. The one named before was a guess.
    change([...rest.map((x) => (tool === 'k' && x.code === code ? { ...x, code: code === 'K' ? (x.square > 55 || x.square < 8 ? 'R' : 'P') : x.square > 55 || x.square < 8 ? 'r' : 'p' } : x)), { square: s, code, sure: true }]);
  };
  const spots = useMemo(() => (kept ? stands({ corners: kept.corners, turn: kept.turn }) : []), [kept]);
  /** The part of the photo that shows the board and what stands on it, as large as the screen allows. */
  const cut = useMemo(() => {
    if (!kept || !spots.length) return null;
    const xs: number[] = [], ys: number[] = []; for (const [x, y] of kept.corners) { xs.push(x); ys.push(y); } for (const q of spots) { xs.push(q.x + q.ux * 1.8 * q.tall * q.w); ys.push(q.y + q.uy * 1.8 * q.tall * q.w); }
    const pad = kept.w * 0.02, x = Math.max(0, Math.min(...xs) - pad), y = Math.max(0, Math.min(...ys) - pad); return { x, y, w: Math.min(kept.w, Math.max(...xs) + pad) - x, h: Math.min(kept.h, Math.max(...ys) + pad) - y };
  }, [kept, spots]);
  const badge = (s: number): [number, number] => { const q = spots[s]; return [q.x - q.ux * 0.3 * q.w * q.deep, q.y - q.uy * 0.3 * q.w * q.deep]; };
  /** The piece under the finger in the photo, or else the square. */
  const touch = (e: React.MouseEvent) => {
    if (!kept || !cut) return;
    const r = e.currentTarget.getBoundingClientRect(), x = cut.x + ((e.clientX - r.left) / r.width) * cut.w, y = cut.y + ((e.clientY - r.top) / r.height) * cut.h; let best = 0.3, at = -1;
    for (const m of men) { const [a, b] = badge(m.square), d = Math.hypot(x - a, y - b) / spots[m.square].w; if (d < best) { best = d; at = m.square; } }
    if (at >= 0) { tap(at); return; }
    best = 0.42;
    const far = (s: number, tall: number) => { const q = spots[s], dx = x - q.x, dy = y - q.y, up = Math.max(0, Math.min(tall * q.tall * q.w, dx * q.ux + dy * q.uy)); return Math.hypot(dx - q.ux * up, dy - q.uy * up) / q.w; };
    for (const m of men) { const d = far(m.square, 1); if (d < best) { best = d; at = m.square; } }
    if (at < 0) { best = 0.6; for (let s = 0; s < 64; s++) { const d = far(s, 0); if (d < best) { best = d; at = s; } } }
    if (at >= 0) tap(at);
  };
  const fen = () => { const start = placementOf(squares) === HOME; return encodeURIComponent(fenOf(squares, kept?.to ?? 'w', start ? 'KQkq' : '')); };
  const tag = kept && shot && !busy && (() => { const map = homography(kept.corners), put = (x: number, y: number) => { const [a, b] = map(...turned(x, y, kept.turn)); return { left: `${(a / shot.w) * 100}%`, top: `${(b / shot.h) * 100}%` }; }; return <><b className="army-tag" style={put(0.5, 0.94)}>White</b><b className="army-tag" data-black style={put(0.5, 0.06)}>Black</b></>; })();
  const pickers = (red: boolean) => (
    <><label className={red ? 'btn red file' : 'btn file'}><Camera size={18} />Take a photo<input type="file" accept="image/*" capture="environment" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="btn file"><ImageUp size={18} />Choose a picture<input type="file" accept="image/*" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label></>
  );

  if (stage === 'start' || (stage === 'corners' && !shot)) return (
    <div className="follow"><div className="follow-intro">
      <h1>A photo of a real board</h1>
      <p className="lead">Take one photo of the pieces on the table. Get the position back, ready to analyse.</p>
      <div className="row">{pickers(true)}</div>
      {error && <p className="error" role="alert">{error}</p>}{busy && <p role="status">Opening the picture…</p>}
      <ul className="promise">
        <li><ScanLine size={26} /><span><b>The app finds the pieces</b>It looks for the board, and for the squares where a white or a black piece stands.</span></li>
        <li><Pencil size={26} /><span><b>You name them</b>It cannot tell a wooden knight from a bishop. Tap the ones that are not pawns.</span></li>
        <li><HardDrive size={26} /><span><b>Read on this device</b>Your photo is not uploaded, and it is not kept after you close the app.</span></li>
      </ul>
      <p className="dim">Take it from above the pieces, at an angle, with all four corners in the picture. This part was tested on drawn boards only, so check the result.</p>
    </div></div>
  );
  if (stage === 'corners') return (
    <div className="follow" data-stage="corners">
      <Picker arrows={[]} flipped={false} pic={shot!} corners={corners} busy={busy} onChange={(c, done) => { setCorners(c); if (done) { setFound(true); void read(shot!, c, turn); } else setKept(null); }}>{tag}</Picker>
      <div className="follow-text">
        <h1 className="status" role="status">{busy ? (corners ? 'Reading the pieces…' : 'Looking for the board…') : found ? 'Do the lines lie on the squares?' : 'Show me the board'}</h1>
        <p className={found ? 'dim' : undefined}>{found ? 'Drag the four corners to the corners of the squares, not to the edge of the wood.' : 'The board was hard to find. Drag the four corners onto it.'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row"><button className="btn red big" disabled={busy || !kept} onClick={() => { setStage('names'); setTool(kept!.men.some((m) => m.code === 'K') && kept!.men.some((m) => m.code === 'k') ? 'q' : 'k'); }}>Name the pieces<ChevronRight size={20} /></button><button className="btn" disabled={busy || !kept} onClick={spin}><RotateCw size={16} />Turn the sides</button><button className="btn" onClick={remove}>New picture</button></div>
      </div>
    </div>
  );
  return (
    <div className="wood">
      {shot && cut && shot.w === kept?.w && shot.h === kept.h && (
        <div className="wood-pic" onClick={touch} style={{ aspectRatio: `${cut.w} / ${cut.h}`, '--ratio': cut.w / cut.h } as React.CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot.url} alt="Your picture" draggable={false} style={{ width: `${(shot.w / cut.w) * 100}%`, left: `${(-cut.x / cut.w) * 100}%`, top: `${(-cut.y / cut.h) * 100}%` }} />
          {men.map((m) => { const q = spots[m.square]; return <i key={m.square} data-doubt={!m.sure || undefined} style={{ left: `${((badge(m.square)[0] - cut.x) / cut.w) * 100}%`, top: `${((badge(m.square)[1] - cut.y) / cut.h) * 100}%`, width: `${((q.w * 0.6) / cut.w) * 100}%` }} aria-hidden><Piece code={m.code} /></i>; })}
        </div>
      )}
      <div className="wood-name">
        <h1 className="status" role="status">{missing ? (missing === 'K' ? 'Tap the white king' : 'Tap the black king') : 'Which ones are not pawns?'}</h1>
        <div className="wood-tools" role="group" aria-label="What a tap does">
          {TOOLS.map((t) => <button key={t} type="button" aria-pressed={tool === t} aria-label={PIECE_NAME[t].replace(/^./, (c) => c.toUpperCase())} onClick={() => { setTool(t); setHint(''); }}><Piece code={t.toUpperCase()} /></button>)}
          <button type="button" className="word" aria-pressed={tool === 'white'} onClick={() => { setTool('white'); setHint(''); }}>White</button><button type="button" className="word" aria-pressed={tool === 'black'} onClick={() => { setTool('black'); setHint(''); }}>Black</button><button type="button" className="word" aria-pressed={tool === 'empty'} onClick={() => { setTool('empty'); setHint(''); }}>Empty</button>
        </div>
        <p className={hint ? 'error' : 'dim'} role="status">{hint || (tool === 'empty' ? 'Tap a square where no piece stands.' : tool === 'white' || tool === 'black' ? 'Tap a piece to change its colour, or an empty square to put one there.' : shot ? 'Choose a piece, then tap it in the photo or on the board.' : 'Choose a piece, then tap it on the board.')}</p>
      </div>
      <div className="wood-board"><Board solid fen={`${placementOf(squares)} ${kept?.to ?? 'w'} - - 0 1`} onSquare={(s) => tap((8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0]))} marks={Object.fromEntries(doubt.map((m) => [name(m.square), 'var(--doubt)']))} label="The pieces that were found. Choose a name, then a piece" /></div>
      <div className="wood-text">
        {doubt.length > 0 && <p>{doubt.length === 1 ? 'Look at the marked square again.' : `Look at the ${doubt.length} marked squares again.`}</p>}
        <div className="seg" role="group" aria-label="Side to move"><button type="button" aria-pressed={kept?.to !== 'b'} onClick={() => setKept((k) => k && { ...k, to: 'w' })}>White to move</button><button type="button" aria-pressed={kept?.to === 'b'} onClick={() => setKept((k) => k && { ...k, to: 'b' })}>Black to move</button></div>
        {problem && <p className="error" role="status">{problem}</p>}
        <div className="row"><button className="btn red" disabled={!!problem} onClick={() => go(`board/${fen()}`)}><Search size={16} />Analyse</button><button className="btn" disabled={!!problem} onClick={() => go(`play/${fen()}`)}><Swords size={16} />Play from here</button><button className="btn" disabled={!!problem} onClick={() => go(`board/edit/${fen()}`)}><Pencil size={16} />Castling and more</button></div>
        <div className="row">{shot && <button className="btn" onClick={() => setStage('corners')}><ScanLine size={16} />Back to the corners</button>}<button className="btn" onClick={remove}><Trash2 size={16} />New picture</button></div>
      </div>
    </div>
  );
}
