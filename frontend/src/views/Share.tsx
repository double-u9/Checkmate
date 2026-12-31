'use client';
import { Check, Copy, Download, Puzzle, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GameReview } from '@/core/types';
import { gameToLink, type Game } from '@/lib/games';
import { numbered } from '@/core/explain';
import { tr } from '@/i18n';
import { drawCard } from '@/lib/card';
import { Dialog } from '@/ui/Dialog';

export function ShareSheet({ game, review, ply, onClose }: { game: Game; review: GameReview; ply: number; onClose: () => void }) {
  const move = review.moves[ply - 1];
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    let url = '', gone = false;
    drawCard(game, review, ply).then((blob) => { if (gone) return; url = URL.createObjectURL(blob); setImg({ url, blob }); }).catch(() => setFailed(true));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [game, review, ply]);
  const name = `checkmate-${game.white}-${game.black}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const file = img && new File([img.blob], `${name}.png`, { type: 'image/png' });
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setCopied('failed'); }
  };
  return (
    <Dialog title="Share this game" onClose={onClose}>
      <div className="share">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="card-frame">{img ? <img src={img.url} alt={`Poster of ${game.white} against ${game.black} with both accuracies and the best moment`} /> : <p>{failed ? 'The picture could not be drawn in this browser.' : 'Drawing the poster…'}</p>}</div>
        <div className="stack">
          {canShare && <button className="btn red" onClick={() => navigator.share({ files: [file!], title: 'Checkmate' }).catch(() => undefined)}><Share2 size={18} />Send the poster</button>}
          <a className={`btn${canShare ? '' : ' red'}`} href={img?.url} download={`${name}.png`} aria-disabled={!img}><Download size={18} />Save the poster</a>
          <button className="btn" onClick={() => copy('link', gameToLink(game))}>{copied === 'link' ? <Check size={18} /> : <Copy size={18} />}{copied === 'link' ? 'Link copied' : 'Copy a link to this game'}</button>
          {ply > 0 && <button className="btn" onClick={() => copy('move', gameToLink(game, ply))}>{copied === 'move' ? <Check size={18} /> : <Copy size={18} />}{copied === 'move' ? 'Link copied' : `Copy a link to ${numbered(move!.before, [move!.san])}`}</button>}
          {move?.best && move.rating !== 'book' && move.rating !== 'forced' && <button className="btn" onClick={() => copy('dare', `${tr('Can you find the best move?')} ${location.origin}${location.pathname}#/train/friend/${encodeURIComponent(move.before)}/${move.best!.uci}`)}>{copied === 'dare' ? <Check size={18} /> : <Puzzle size={18} />}{copied === 'dare' ? 'Copied. Send it to a friend.' : 'Dare a friend with this position'}</button>}
          <button className="btn" onClick={() => copy('pgn', game.pgn)}>{copied === 'pgn' ? <Check size={18} /> : <Copy size={18} />}{copied === 'pgn' ? 'PGN copied' : 'Copy the PGN'}</button>
          {copied === 'failed' && <p role="alert">This browser blocked copying.</p>}
          <p className="dim">The link holds the game itself. Whoever opens it can review it, with no account.</p>
        </div>
      </div>
    </Dialog>
  );
}
