'use client';
/** A video, held still at the moment you want to read. */
import { ChevronLeft, ChevronRight, ScanLine, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function Frames({ file, busy, onRead, onClose }: { file: File; busy: boolean; onRead: (b: Blob) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), [at, setAt] = useState(0), [long, setLong] = useState(0), [error, setError] = useState('');
  useEffect(() => { const v = video.current!, url = URL.createObjectURL(file); v.src = url; return () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }; }, [file]);
  const seek = (t: number) => { const v = video.current!; v.pause(); v.currentTime = Math.max(0, Math.min(long, t)); };
  const read = () => {
    const v = video.current!; v.pause();
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => (b ? onRead(b) : setError('This picture could not be opened.')), 'image/png');
  };
  return (
    <section className="frames">
      <header><h2>Stop at the position</h2><button type="button" className="icon" onClick={onClose} aria-label="Close the video"><X size={20} /></button></header>
      <video ref={video} muted playsInline preload="auto" onLoadedData={(e) => { setLong(e.currentTarget.duration); if (!e.currentTarget.videoWidth) setError('This browser cannot show this video. Try an MP4.'); }} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onSeeked={(e) => setAt(e.currentTarget.currentTime)} onError={() => { if (video.current?.getAttribute('src')) setError('This browser cannot show this video. Try an MP4.'); }} onClick={(e) => { const v = e.currentTarget; if (v.paused) void v.play(); else v.pause(); }} />
      {error && <p className="error" role="alert">{error}</p>}
      {long > 0 && <>
        <div className="scrub"><button type="button" className="btn" onClick={() => seek(at - 1)} aria-label="One second back"><ChevronLeft size={18} /></button><input type="range" min={0} max={long} step={0.05} value={at} aria-label="Moment in the video" onChange={(e) => seek(Number(e.target.value))} /><button type="button" className="btn" onClick={() => seek(at + 1)} aria-label="One second on"><ChevronRight size={18} /></button><time>{clock(at)} / {clock(long)}</time></div>
        <button type="button" className="btn red big" disabled={busy} onClick={read}><ScanLine size={20} />Read this moment</button></>}
      <small className="dim">The video stays on this device.</small>
    </section>
  );
}
