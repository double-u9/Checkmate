'use client';
import { BookA, Camera, GraduationCap, Grid3x3, Network, ScanSearch, Search, Swords, Castle, Users, type LucideIcon } from 'lucide-react';
import { useSettings } from '@/lib/settings';

/** The screens that share a section. They stand above each of them in the same order, so that the neighbours can always be seen. */
const WAYS: Record<'play' | 'learn' | 'review', { label: string; all: [to: string, name: string, icon: LucideIcon][] }> = {
  play: { label: 'Ways to play', all: [['play', 'Computer', Swords], ['online', 'People', Users], ['tower', 'Tower', Castle]] },
  learn: { label: 'Ways to learn', all: [['learn', 'Lessons', GraduationCap], ['openings', 'Openings', Network], ['terms', 'Words', BookA]] },
  review: { label: 'Ways to review', all: [['review', 'A game', ScanSearch], ['scan', 'Photo', Camera], ['board', 'Board', Grid3x3], ['scout', 'Opponent', Search]] },
};
export function Ways({ of, now }: { of: keyof typeof WAYS; now: string }) {
  const { kids } = useSettings(), w = WAYS[of];
  if (kids) return null;
  return <nav className="ways" aria-label={w.label}>{w.all.map(([to, name, Icon]) => <a key={to} href={`#/${to}`} aria-current={to === now ? 'page' : undefined}><Icon size={17} aria-hidden /><span>{name}</span></a>)}</nav>;
}
