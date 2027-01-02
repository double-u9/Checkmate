import { memo } from 'react';
import type { Rating } from '@/core/types';
import { usePieces } from '@/lib/pieces';
import { useSettings } from '@/lib/settings';
import { markMarkup, badgeMarkup, PIECE_DEFS, pieceMarkup, RATING_LABEL } from './art';

export function Badge({ rating, size = 22, label = false }: { rating: Rating; size?: number; label?: boolean }) {
  return (
    <svg className="badge" viewBox="0 0 100 100" width={size} height={size}
      {...(label ? { role: 'img', 'aria-label': RATING_LABEL[rating] } : { 'aria-hidden': true })}
      dangerouslySetInnerHTML={{ __html: badgeMarkup(rating) }} />
  );
}

export const Piece = memo(function Piece({ code, size }: { code: string; size?: number }) {
  usePieces(); useSettings();
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden dangerouslySetInnerHTML={{ __html: pieceMarkup(code) }} />;
});

/** One of the six pieces as a flat shape. */
export const Mark = ({ of }: { of: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }) => <svg className="figure" viewBox="0 0 100 100" aria-hidden dangerouslySetInnerHTML={{ __html: markMarkup(of) }} />;

/** Shared gradients; mounted once at the top of the app. */
export function PieceDefs() {
  return <svg width="0" height="0" aria-hidden style={{ position: 'absolute' }} dangerouslySetInnerHTML={{ __html: `<defs>${PIECE_DEFS}</defs>` }} />;
}
