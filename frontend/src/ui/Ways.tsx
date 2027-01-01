'use client';
import { useSettings } from '@/lib/settings';

/** The screens that share a section. They stand above each of them in the same order, so that the neighbours can always be seen. */
const WAYS: Record<'play' | 'learn' | 'review', { label: string; all: [to: string, name: string][] }> = {
  play: { label: 'Ways to play', all: [['play', 'Computer'], ['online', 'People'], ['tower', 'Tower']] },
  learn: { label: 'Ways to learn', all: [['learn', 'Lessons'], ['openings', 'Openings'], ['terms', 'Words']] },
  review: { label: 'Ways to review', all: [['review', 'A game'], ['scan', 'Photo'], ['board', 'Board'], ['scout', 'Opponent']] },
};
export function Ways({ of, now }: { of: keyof typeof WAYS; now: string }) {
  const { kids } = useSettings(), w = WAYS[of];
  if (kids) return null;
  return <nav className="ways" aria-label={w.label}>{w.all.map(([to, name]) => <a key={to} href={`#/${to}`} aria-current={to === now ? 'page' : undefined}>{name}</a>)}</nav>;
}
