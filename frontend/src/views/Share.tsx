'use client';
import { Check, Copy, Download, Puzzle, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GameReview } from '@/core/types';
import { EmbedMaker } from './Embed';
import { gameToLink, type Game } from '@/lib/games';
import { numbered } from '@/core/explain';
import { tr } from '@/i18n';
import { drawCard } from '@/lib/card';
import { drawGif, drawPrint, drawSticker } from '@/lib/prints';
import { Dialog } from '@/ui/Dialog';

type Kind = 'poster' | 'moves' | 'sticker' | 'print';
const KIND: Record<Kind, [string, string, string]> = { poster: ['Poster', 'poster', 'png'], moves: ['Five moves', 'moves', 'gif'], sticker: ['Sticker', 'sticker', 'png'], print: ['For the wall', 'print', 'png'] };
/** The move worth a sticker: the open one, or else the best of the game. */
const starOf = (review: GameReview, ply: number) => review.moves[ply - 1] ?? review.moves.find((m) => m.rating === 'brilliant') ?? review.moves.find((m) => m.rating === 'great') ?? review.moves[review.moves.length - 1];

export function ShareSheet({ game, review, ply, flipped, onClose }: { game: Game; review: GameReview; ply: number; flipped: boolean; onClose: () => void }) {
  const move = review.moves[ply - 1];
  const [img, setImg] = useState<{ url: string; blob: Blob } | null>(null);
  const [kind, setKind] = useState<Kind>('poster');
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    let url = '', gone = false;
    const star = starOf(review, ply);
    const job = kind === 'poster' ? drawCard(game, review, ply) : kind === 'moves' ? drawGif(review, ply || star.ply, flipped) : kind === 'sticker' ? drawSticker(star) : drawPrint(game, review);
    job.then((blob) => { if (gone) return; url = URL.createObjectURL(blob); setImg({ url, blob }); }).catch(() => setFailed(true));
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [game, review, ply, kind, flipped]);
  const name = `checkmate-${game.white}-${game.black}-${KIND[kind][1]}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), end = KIND[kind][2];
  const file = img && new File([img.blob], `${name}.${end}`, { type: `image/${end}` });
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setCopied('failed'); }
  };
  return (
    <Dialog title="Share this game" onClose={onClose}>
      <div className="share">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="card-frame" data-kind={kind}>{img ? <img src={img.url} alt={kind === 'poster' ? `Poster of ${game.white} against ${game.black} with both accuracies and the best moment` : KIND[kind][0]} /> : <p>{failed ? 'The picture could not be drawn in this browser.' : 'Drawing…'}</p>}</div>
        <div className="stack">
          <div className="seg kinds" role="group" aria-label="What to make">{(Object.keys(KIND) as Kind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { if (k !== kind) { setImg(null); setFailed(false); setKind(k); } }}>{KIND[k][0]}</button>)}</div>
          {canShare && <button className="btn red" onClick={() => navigator.share({ files: [file!], title: 'Checkmate' }).catch(() => undefined)}><Share2 size={18} />Send it</button>}
          <a className={`btn${canShare ? '' : ' red'}`} href={img?.url} download={`${name}.${end}`} aria-disabled={!img}><Download size={18} />Save it</a>
          <button className="btn" onClick={() => copy('link', gameToLink(game))}>{copied === 'link' ? <Check size={18} /> : <Copy size={18} />}{copied === 'link' ? 'Link copied' : 'Copy a link to this game'}</button>
          {ply > 0 && <button className="btn" onClick={() => copy('move', gameToLink(game, ply))}>{copied === 'move' ? <Check size={18} /> : <Copy size={18} />}{copied === 'move' ? 'Link copied' : `Copy a link to ${numbered(move!.before, [move!.san])}`}</button>}
          {move?.best && move.rating !== 'book' && move.rating !== 'forced' && <button className="btn" onClick={() => copy('dare', `${tr('Can you find the best move?')} ${location.origin}${location.pathname}#/train/friend/${encodeURIComponent(move.before)}/${move.best!.uci}`)}>{copied === 'dare' ? <Check size={18} /> : <Puzzle size={18} />}{copied === 'dare' ? 'Copied. Send it to a friend.' : 'Dare a friend with this position'}</button>}
          <button className="btn" onClick={() => copy('pgn', game.pgn)}>{copied === 'pgn' ? <Check size={18} /> : <Copy size={18} />}{copied === 'pgn' ? 'PGN copied' : 'Copy the PGN'}</button>
          <EmbedMaker what={gameToLink(game, ply).split('#/')[1]} flipped={flipped} />
          {copied === 'failed' && <p role="alert">This browser blocked copying.</p>}
          <p className="dim">The link holds the game itself. Whoever opens it can review it, with no account.</p>
        </div>
      </div>
    </Dialog>
  );
}
