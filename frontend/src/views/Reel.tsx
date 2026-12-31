'use client';
import { Clapperboard, Download, ImageDown, Pause, Play, Share2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { frame, landed } from '@/core/recap';
import type { GameReview } from '@/core/types';
import { isArabic } from '@/i18n';
import type { Game } from '@/lib/games';
import { film, H, makeReel, picture, stillOf, videoKind, W, type Reel } from '@/lib/reel';
import { isCalm } from '@/lib/settings';
import { cueFor, play, playRating } from '@/lib/sound';
import { Dialog } from '@/ui/Dialog';

const nameOf = (g: Game) => `checkmate-${g.white}-${g.black}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const canSend = (f: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });

export function ReelView({ game, review, onClose }: { game: Game; review: GameReview; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), time = useRef(0), heard = useRef(''), job = useRef<AbortController | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(() => isCalm());
  const [making, setMaking] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; file: File } | null>(null);
  const [error, setError] = useState('');
  const bars = useRef<HTMLDivElement>(null);
  const busy = making !== null;

  useEffect(() => { let gone = false; makeReel(game, review).then((r) => { if (!gone) setReel(r); }).catch(() => setError('The picture could not be drawn in this browser.')); return () => { gone = true; job.current?.abort(); }; }, [game, review]);
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

  const draw = useCallback((r: Reel, ms: number, aloud: boolean) => {
    time.current = ms;
    const x = canvas.current?.getContext('2d'); if (x) r.paint(x, ms);
    const now = r.at(Math.min(ms, r.total - 1)), shot = r.shots[now.i]; setI(now.i);
    bars.current?.querySelectorAll('i').forEach((b, k) => { b.style.transform = `scaleX(${k < now.i ? 1 : k > now.i ? 0 : now.ms / shot.ms})`; });
    if (!aloud || !('to' in shot)) return;
    // Each move is heard once, when its piece sets off, and its rating when it lands.
    const { ply } = frame(shot, now.ms), rated = shot.kind !== 'opening' && now.ms > landed(shot), key = `${now.i}:${ply}:${rated}`;
    if (key === heard.current) return;
    const before = heard.current; heard.current = key;
    if (rated && before === `${now.i}:${ply}:false`) playRating(review.moves[ply - 1].rating);
    else if (ply > shot.from && !rated) play(cueFor(review.moves[ply - 1].san));
  }, [review]);

  useEffect(() => {
    if (!reel || busy) return;
    if (paused) { draw(reel, isCalm() ? stillOf(reel, reel.at(time.current).i) : time.current, false); return; }
    let id = 0, last = performance.now();
    const step = (now: number) => {
      const ms = Math.min(reel.total - 1, time.current + Math.min(100, now - last)); last = now;
      draw(reel, ms, true);
      if (ms >= reel.total - 1) setPaused(true); else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [reel, paused, busy, draw]);

  const to = useCallback((k: number) => {
    if (!reel || busy) return;
    const at = Math.max(0, Math.min(reel.shots.length - 1, k));
    if (isCalm()) return draw(reel, stillOf(reel, at), false);
    draw(reel, k >= reel.shots.length ? reel.total - 1 : reel.startOf(at), false); setPaused(false);
  }, [reel, busy, draw]);
  const again = () => { if (!reel) return; if (paused && time.current >= reel.total - 1) to(0); else setPaused((v) => !v); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) { e.preventDefault(); to(i + (isArabic() ? -step : step)); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [to, i]);

  const make = async () => {
    if (!reel) return;
    setError(''); setMaking(0); heard.current = ''; job.current = new AbortController();
    try {
      const blob = await film(reel, (ms) => { draw(reel, Math.min(ms, reel.total - 1), true); setMaking(Math.min(100, Math.round((ms / reel.total) * 100))); }, job.current.signal);
      setVideo({ url: URL.createObjectURL(blob), file: new File([blob], `${nameOf(game)}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: blob.type }) });
      setPaused(true);
    } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message); }
    finally { setMaking(null); }
  };
  const send = (f: File) => navigator.share({ files: [f], title: 'Checkmate' }).catch(() => undefined);
  const save = (blob: Blob, name: string) => { const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
  const still = async () => { if (!reel) return; setPaused(true); try { const b = await picture(reel, i), f = new File([b], `${nameOf(game)}-${i + 1}.png`, { type: 'image/png' }); if (canSend(f) && matchMedia('(pointer: coarse)').matches) await send(f); else save(b, f.name); } catch { setError('The picture could not be drawn in this browser.'); } };

  return (
    <Dialog title="The story of the game" onClose={onClose} bare>
      <div className="reel">
        <div className="reel-screen">
          <canvas ref={canvas} width={W} height={H} role="img" aria-label={`The story of ${game.white} against ${game.black}, shot ${i + 1}`} />
          <div className="reel-bars" ref={bars} aria-hidden>{(reel?.shots ?? [0, 1, 2, 3, 4]).map((_, k) => <span key={k}><i /></span>)}</div>
          <button className="reel-back" aria-label="Previous shot" disabled={busy} onClick={() => to(i - 1)} />
          <button className="reel-next" aria-label="Next shot" disabled={busy} onClick={() => to(i + 1)} />
          {!reel && !error && <p className="reel-wait">Setting the scene…</p>}
        </div>
        <div className="reel-tools">
          {error && <p role="alert">{error}</p>}
          {busy ? <><p role="status">{`Filming, ${making}%. Keep this page open.`}</p><button className="btn" onClick={() => job.current?.abort()}>Stop</button></>
            : video ? <>{canSend(video.file) && <button className="btn red" onClick={() => send(video.file)}><Share2 size={18} />Send the video</button>}<button className={`btn${canSend(video.file) ? '' : ' red'}`} onClick={() => save(video.file, video.file.name)}><Download size={18} />Save the video</button></>
              : videoKind() && <button className="btn red" disabled={!reel} onClick={make}><Clapperboard size={18} />Make a video</button>}
          {!busy && <><button className="btn" disabled={!reel} onClick={still}><ImageDown size={18} />This shot as a picture</button>
            <button className="icon" aria-label={paused ? 'Play' : 'Pause'} onClick={again}>{paused ? <Play /> : <Pause />}</button></>}
          <button className="icon" aria-label="Close the story" onClick={onClose}><X /></button>
        </div>
      </div>
    </Dialog>
  );
}
