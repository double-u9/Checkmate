'use client';
/** A game on a real board, written down by the camera as it is played. */
import { Camera, ChevronRight, Eye, Flag, HardDrive, Hand, Pause, Play as PlayIcon, RotateCw, ScanLine, Trash2, Undo2, Video, Volume2, VolumeX } from 'lucide-react';
import { Chess } from 'chess.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameMove } from '@/core/types';
import { homography, type Corners } from '@/core/vision';
import { lookAt, points, START, turned, Watcher, wayRound, type Guess, type Look, type News, type View } from '@/core/watch';
import { fromPgn } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { hush, sayAloud, useVoice } from '@/lib/say';
import { loadPicture, type Picture } from '@/lib/scan';
import { cueFor, play } from '@/lib/sound';
import { Board } from '@/ui/Board';
import { MoveList } from '@/ui/MoveList';
import { open } from './Bring';
import { Picker } from './Scan';

const TICK = 250, WIDE = 960;
/** The picture that the camera gives now, always at the same size. */
function shoot(v: HTMLVideoElement, c: HTMLCanvasElement): ImageData | null {
  if (!v.videoWidth) return null;
  const k = Math.min(1, WIDE / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(v, 0, 0, w, h);
  return x.getImageData(0, 0, w, h);
}
const guessAt = (w: number, h: number): Corners => { const s = Math.min(w, h) * 0.36, x = w / 2, y = h / 2; return [[x - s * 0.8, y - s * 0.8], [x + s * 0.8, y - s * 0.8], [x + s, y + s * 0.8], [x - s, y + s * 0.8]]; };
const cameraError = (e: unknown) => {
  const n = (e as Error)?.name;
  return n === 'NotAllowedError' ? 'The camera is blocked for this site. Allow it in the browser, then try again.' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'No camera was found on this device.' : n === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : 'The camera did not open.';
};

/** Looks for the board, or makes corners exact that are nearly right. */
const findCorners = (d: ImageData, fen: string, near?: View) => new Promise<Corners | null>((ok) => {
  const w = new Worker(new URL('../lib/watch.worker.ts', import.meta.url), { type: 'module' }), end = (c: Corners | null) => { w.terminate(); ok(c); };
  w.onmessage = ({ data }) => end(data); w.onerror = () => end(null);
  const rgba = d.data.slice().buffer; w.postMessage({ rgba, w: d.width, h: d.height, fen, near }, [rgba]);
});

type Stage = 'start' | 'place' | 'corners' | 'go';
interface Mark { view: View; look: Look; sure: boolean; colours: boolean }

export function FollowView() {
  const [ucis, setUcis] = useKept<string[]>('follow:line', []), [saved, setCorners] = useKept<{ w: number; h: number; c: Corners } | null>('follow:corners', null);
  const [stage, setStage] = useState<Stage>('start'), [source, setSource] = useState<'camera' | 'file' | null>(null), [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null), stream = useRef<MediaStream | null>(null), url = useRef('');
  const [pic, setPic] = useState<(Picture & { data: ImageData }) | null>(null), [corners, setAt] = useState<Corners | null>(null), [mark, setMark] = useState<Mark | null>(null), [seeking, setSeeking] = useState(false);
  const watcher = useRef<Watcher | null>(null), view = useRef<{ at: Float32Array; w: number; h: number } | null>(null);
  /** How many moves came before the corners were last set. */
  const base = useRef<string[]>([]);
  const [news, setNews] = useState<News['kind']>('same'), [choice, setChoice] = useState<Guess[]>([]), [fixed, setFixed] = useState(''), [promo, setPromo] = useState(false), [held, setHeld] = useState(false), [ended, setEnded] = useState(false);
  const [aloud, setAloud] = useKept('follow:aloud', false), voice = useVoice(), [at, setAtPly] = useState<number | null>(null);

  const g = useMemo(() => { const c = new Chess(START), moves: GameMove[] = []; for (const u of ucis) { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); moves.push({ ply: moves.length + 1, side: m.color, san: m.san, uci: m.lan, from: m.from, to: m.to, before: m.before, after: m.after } as GameMove); } return { moves, fen: c.fen(), over: c.isCheckmate() ? 'mate' : c.isStalemate() || c.isInsufficientMaterial() ? 'draw' : '' }; }, [ucis]);

  const close = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null;
    if (video.current) { video.current.srcObject = null; video.current.removeAttribute('src'); video.current.load(); }
    if (url.current) URL.revokeObjectURL(url.current); url.current = ''; hush();
  }, []);
  useEffect(() => close, [close]);
  // The screen stays on while a game is followed.
  useEffect(() => {
    if (stage !== 'go' || ended || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined, live = true;
    const hold = () => { if (document.visibilityState === 'visible') void navigator.wakeLock.request('screen').then((l) => { if (live) lock = l; else void l.release(); }).catch(() => undefined); };
    hold(); document.addEventListener('visibilitychange', hold);
    return () => { live = false; document.removeEventListener('visibilitychange', hold); void lock?.release(); };
  }, [stage, ended]);

  const openCamera = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) { setError('This browser cannot open the camera here. Try a recorded video.'); return; }
    try {
      close(); const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (!video.current) { s.getTracks().forEach((t) => t.stop()); return; }
      stream.current = s; s.getTracks()[0].addEventListener('ended', () => setError('The camera stopped. Open it again to go on.'));
      video.current.srcObject = s; await video.current.play().catch(() => undefined); setSource('camera'); setStage('place');
    } catch (e) { setError(cameraError(e)); }
  };
  const openFile = (f?: File) => {
    if (!f || !video.current) return;
    setError(''); close(); url.current = URL.createObjectURL(f); video.current.src = url.current; setSource('file'); setStage('place');
  };

  /** Which way round the board lies, seen through these corners. */
  const orient = useCallback((p: { data: ImageData }, c: Corners, turn?: number) => {
    const see = (t: number) => lookAt(p.data.data, p.data.width, p.data.height, points({ corners: c, turn: t })), way = wayRound(see, g.fen), t = turn ?? way.turn;
    setMark({ view: { corners: c, turn: t }, look: see(t), sure: way.sure, colours: way.colours });
  }, [g.fen]);
  const take = async () => {
    const v = video.current!, data = shoot(v, canvas.current!); if (!data) { setError('There is no picture yet. Wait a moment.'); return; }
    if (source === 'file') v.pause();
    setError(''); setSeeking(true); setStage('corners'); setMark(null);
    const blob = await new Promise<Blob | null>((ok) => canvas.current!.toBlob(ok, 'image/jpeg', 0.92)); if (!blob) { setError('This picture could not be opened.'); setStage('place'); return; }
    const shot = { ...await loadPicture(blob), data }; setPic(shot); setAt(null);
    // The corners of last time still fit when the phone was not moved. Otherwise the app looks for the board.
    let c = saved && saved.w === data.width && saved.h === data.height && wayRound((t) => lookAt(data.data, data.width, data.height, points({ corners: saved.c, turn: t })), g.fen).sure ? saved.c : null;
    c ??= await findCorners(data, g.fen) ?? guessAt(data.width, data.height); setAt(c); orient(shot, c); setSeeking(false);
  };
  const fit = async () => { if (!pic || !mark) return; setSeeking(true); const c = await findCorners(pic.data, g.fen, mark.view); if (c) { setAt(c); orient(pic, c, mark.view.turn); } setSeeking(false); };
  const begin = () => {
    if (!mark || !pic) return;
    const { width: w, height: h } = pic.data;
    setCorners({ w, h, c: mark.view.corners }); view.current = { at: points(mark.view), w, h }; watcher.current = new Watcher(mark.view, mark.look, g.fen); base.current = ucis;
    setNews('same'); setChoice([]); setFixed(''); setPromo(false); setHeld(false); setEnded(false); setAtPly(null); setStage('go');
    void video.current?.play().catch(() => undefined);
  };

  const settle = useCallback(() => { const w = watcher.current; if (w) setUcis([...base.current, ...w.moves]); setChoice([]); }, [setUcis]);
  const tell = useCallback((san: string) => { play(cueFor(san)); if (aloud) sayAloud(san); }, [aloud]);
  useEffect(() => {
    if (stage !== 'go' || held || ended || g.over) return;
    const t = setInterval(() => {
      const v = video.current, q = view.current, w = watcher.current; if (!v || !q || !w || v.paused || v.seeking || v.readyState < 2) return;
      const data = shoot(v, canvas.current!); if (!data) return;
      if (data.width !== q.w || data.height !== q.h) { setHeld(true); setNews('lost'); return; }
      const n = w.look(lookAt(data.data, q.w, q.h, q.at));
      if (n.kind === 'moving') return;
      setNews(n.kind);
      if (n.kind === 'choose') { setChoice((old) => (old.map((x) => x.uci).join() === n.from.map((x) => x.uci).join() ? old : n.from)); return; }
      if (n.kind === 'move') { setFixed(n.fixed ?? ''); setPromo(n.uci.length > 4); settle(); tell(n.san); }
      else if (n.kind === 'back') { setFixed(''); setPromo(false); settle(); play('move'); }
    }, TICK);
    return () => clearInterval(t);
  }, [stage, held, ended, g.over, settle, tell]);

  const byHand = (from: string, to: string, promotion?: string) => { const w = watcher.current; if (!w) return; const san = w.play(from + to + (promotion ?? '')); settle(); setNews('same'); setPromo(false); setFixed(''); play(cueFor(san)); };
  const undo = () => {
    const w = watcher.current; if (!w || !ucis.length) return;
    if (w.moves.length) w.undo();
    else { base.current = base.current.slice(0, -1); const c = new Chess(START); base.current.forEach((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })); watcher.current = w.from(c.fen()); }
    settle(); setNews('same'); setPromo(false); setFixed(''); setEnded(false); setAtPly(null);
  };
  const promote = (k: string) => { const w = watcher.current; if (!w) return; w.replace(ucis[ucis.length - 1].slice(0, 4) + k); settle(); setPromo(false); };
  const review = (result?: string) => {
    const c = new Chess(START); ucis.forEach((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }));
    c.setHeader('Event', 'Game on a real board'); c.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.')); c.setHeader('White', 'White'); c.setHeader('Black', 'Black'); if (result) c.setHeader('Result', result);
    setUcis([]); open(fromPgn(c.pgn()));
  };
  const again = () => { setUcis([]); setStage(source ? 'place' : 'start'); setEnded(false); setMark(null); setPic(null); };

  const n = ucis.length, turn = g.fen.split(' ')[1] as 'w' | 'b', ply = at ?? n, last = g.moves[ply - 1], over = ended || !!g.over;
  const tag = mark && corners && pic && (() => { const map = homography(corners), put = (x: number, y: number) => { const [a, b] = map(...turned(x, y, mark.view.turn)); return { left: `${(a / pic.w) * 100}%`, top: `${(b / pic.h) * 100}%` }; }; return <><b className="army-tag" style={put(0.5, 0.94)}>White</b><b className="army-tag" data-black style={put(0.5, 0.06)}>Black</b></>; })();
  const status = g.over === 'mate' ? (turn === 'w' ? 'Checkmate. Black won' : 'Checkmate. White won') : g.over ? 'The game is a draw' : ended ? 'The game is over' : held ? 'Paused' : news === 'choose' ? 'Which move was it?' : news === 'lost' ? 'The board is not where it was' : news === 'unclear' ? 'That was not clear' : turn === 'w' ? 'White to move' : 'Black to move';

  return (
    <div className="follow" data-stage={stage}>
      <canvas ref={canvas} hidden />
      {stage === 'start' && (
        <div className="follow-intro">
          <h1>Follow a real game</h1>
          <p className="lead">Stand the phone beside the board and play. Every move is written down for you.</p>
          {n > 0 && <div className="row"><button className="btn red" onClick={() => review()}>Review your {n === 1 ? 'move' : `${n} moves`}<ChevronRight size={18} /></button><button className="btn" onClick={() => setUcis([])}><Trash2 size={16} />Delete this game</button></div>}
          {n > 0 && <p className="dim">A game is still open. Point the camera at the same position to go on with it.</p>}
          <div className="row"><button className="btn red" onClick={() => void openCamera()}><Camera size={18} />{n ? 'Go on with the camera' : 'Open the camera'}</button>
            <label className="btn file"><Video size={18} />Use a recorded video<input type="file" accept="video/*" onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
          {error && <p className="error" role="alert">{error}</p>}
          <ul className="promise">
            <li><ScanLine size={26} /><span><b>High and still</b>Lean the phone on something, so that it sees the whole board from above the pieces.</span></li>
            <li><Eye size={26} /><span><b>All the pieces at home</b>It begins at the starting position. It follows what changes, so any set of pieces will do.</span></li>
            <li><HardDrive size={26} /><span><b>Seen only here</b>The video is read on this device. It is not kept and not uploaded.</span></li>
          </ul>
          <p className="dim">This is an early version, tested on made-up videos of a board only. When it is not certain, it asks you.</p>
        </div>
      )}
      <div className="follow-eye"><video ref={video} muted playsInline controls={source === 'file' && stage !== 'corners'} aria-label="What the camera sees" onError={() => { if (video.current?.getAttribute('src')) { setError('This browser cannot show this video. Try an MP4.'); setStage('start'); } }} /></div>
      {stage === 'place' && (
        <div className="follow-text">
          <h1 className="status">{source === 'file' ? 'Stop at the start of the game' : 'Fit the whole board in'}</h1>
          <p>{n ? 'Set the board to the position where you stopped.' : 'All the pieces stand at home, and no hand is over the board.'}</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row"><button className="btn red big" onClick={() => void take()}><ScanLine size={20} />The board is ready</button><button className="btn" onClick={() => { close(); setSource(null); setStage('start'); }}>Back</button></div>
        </div>
      )}
      {stage === 'corners' && pic && (
        <>
          <Picker arrows={[]} flipped={false} pic={pic} corners={corners} busy={seeking} onChange={(c, done) => { setAt(c); if (done) orient(pic, c); else setMark(null); }}>{tag}</Picker>
          <div className="follow-text">
            <h1 className="status" role="status">{seeking ? 'Looking for the board…' : 'Do the lines lie on the squares?'}</h1>
            <p className={mark && !mark.sure ? 'error' : 'dim'}>{!mark || mark.sure ? 'Drag the four corners to the corners of the squares, not to the edge of the wood.' : n ? 'This does not look like the position where you stopped. Check the corners and the sides.' : 'This does not look like the starting position. Check the corners and the sides.'}</p>
            {mark?.sure && !mark.colours && <p className="error">White needs a light square at the right hand. The board may be turned.</p>}
            <div className="row"><button className="btn red big" disabled={!mark || seeking} onClick={begin}><Eye size={20} />Start following</button><button className="btn" disabled={!mark || seeking} onClick={() => void fit()}><ScanLine size={16} />Fit the lines</button><button className="btn" disabled={!mark || seeking} onClick={() => orient(pic, corners!, (mark!.view.turn + 1) % 4)}><RotateCw size={16} />Turn the sides</button><button className="btn" onClick={() => { setStage('place'); setPic(null); setMark(null); }}>New picture</button></div>
          </div>
        </>
      )}
      {stage === 'go' && (
        <>
          <div className="follow-board"><Board solid fen={g.moves[ply - 1]?.after ?? START} movable={over || at !== null ? null : turn} onMove={byHand} last={last} label="The game on your board" /></div>
          <div className="follow-text">
            <h1 className="status" role="status" data-out={over ? 'draw' : undefined}>{status}</h1>
            {error && <p className="error" role="alert">{error}</p>}
            {news === 'choose' && choice.length > 0 && !held && !over && <div className="row">{choice.map((c) => <button key={c.uci} className="btn red" onClick={() => byHand(c.uci.slice(0, 2), c.uci.slice(2, 4), c.uci[4])}><span dir="ltr">{c.san}</span></button>)}</div>}
            {(news === 'choose' || news === 'unclear') && !held && !over && <p className="dim">You can also play the move on this board yourself.</p>}
            {news === 'lost' && !over && <><p>The phone or the board has moved, or something covers it.</p><div className="row"><button className="btn red" onClick={() => { setHeld(true); setStage('place'); setPic(null); setMark(null); }}><ScanLine size={18} />Set the corners again</button></div></>}
            {fixed && <p className="dim">The move before was read as {fixed}. It is corrected.</p>}
            {promo && !over && <div className="row"><span>The pawn became a</span>{[['q', 'queen'], ['r', 'rook'], ['b', 'bishop'], ['n', 'knight']].map(([k, name]) => <button key={k} className="btn" aria-pressed={ucis[n - 1]?.[4] === k} onClick={() => promote(k)}>{name}</button>)}</div>}
            {over && <div className="row">{g.over ? <button className="btn red big" onClick={() => review()}>Review the game</button> : <><button className="btn red" onClick={() => review('1-0')}>White won</button><button className="btn red" onClick={() => review('0-1')}>Black won</button><button className="btn red" onClick={() => review('1/2-1/2')}>Draw</button><button className="btn" onClick={() => review()}>Not finished</button></>}</div>}
            {over && !g.over && <p className="dim">How did it end? Your game opens in the review.</p>}
            {n === 0 && !over && news === 'same' && <p className="dim">Play the first move, then take your hand away.</p>}
            {n > 0 && <MoveList moves={g.moves} ply={ply} onPick={(p) => setAtPly(p === n ? null : p)} />}
            <div className="row">
              {at !== null && <button className="btn red" onClick={() => setAtPly(null)}>Back to the game</button>}
              {!over && <button className="btn" onClick={() => { const v = video.current; if (held) { setNews('same'); void v?.play(); } else if (source === 'file') v?.pause(); setHeld(!held); }}>{held ? <PlayIcon size={16} /> : <Pause size={16} />}{held ? 'Go on' : 'Pause'}</button>}
              <button className="btn" disabled={!n} onClick={undo}><Undo2 size={16} />Take back</button>
              {voice && <button className="btn" aria-pressed={aloud} onClick={() => setAloud(!aloud)}>{aloud ? <Volume2 size={16} /> : <VolumeX size={16} />}Say the moves</button>}
              {!over && n > 0 && <button className="btn" onClick={() => setEnded(true)}><Flag size={16} />The game is over</button>}
              {over && !g.over && <button className="btn" onClick={() => setEnded(false)}>Back to the game</button>}
              {over && <button className="btn" onClick={again}>New game</button>}
            </div>
            <p className="dim"><Hand size={16} /> A move can be put in by hand at any time. The engine gives no help during the game.</p>
          </div>
        </>
      )}
    </div>
  );
}
