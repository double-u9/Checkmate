'use client';
import { Archive, Award, BookA, Brush, CalendarDays, CalendarRange, Camera, Castle, CircleHelp, Clapperboard, CloudFog, CodeXml, Copy, Crown, Box, Eye, EyeOff, Flag, Gauge, Gem, Globe, GraduationCap, Grid3x3, Hand, Heart, Landmark, Languages, LifeBuoy, Link2, Network, NotebookPen, Palette, Puzzle, Route, Save, Scale, ScanSearch, Search, Share2, ShieldCheck, Shuffle, Skull, Smile, Star, Swords, Target, Timer, TrendingUp, Trophy, UserRound, UsersRound, Video, Volume2, Waves, Zap, type LucideIcon } from 'lucide-react';
import type { Glyph } from '@/core/features';

const ICON: Partial<Record<Glyph, LucideIcon>> = {
  play: Swords, twin: Copy, shuffle: Shuffle, fog: CloudFog, globe: Globe, link: Link2, day: CalendarDays, pair: UsersRound, cup: Trophy, tower: Castle, puzzle: Puzzle, target: Target, timer: Timer, heart: Heart, gauge: Gauge, gem: Gem, shield: ShieldCheck, crown: Crown, scale: Scale, boss: Skull, flag: Flag, up: TrendingUp, buoy: LifeBuoy, star: Star, grid: Grid3x3, route: Route, blind: EyeOff,
  learn: GraduationCap, openings: Network, words: BookA, review: ScanSearch, archive: Archive, legend: Landmark, film: Clapperboard, share: Share2, scout: Search, board: Grid3x3, camera: Camera, video: Video, wood: Camera, notes: NotebookPen, me: UserRound, year: CalendarRange, about: CircleHelp, language: Languages, look: Palette, cube: Box, brush: Brush, sound: Volume2, motion: Waves, sight: Eye, hand: Hand, kids: Smile, save: Save, badge: Award, strength: Zap, code: CodeXml,
};
const NUMBER: Partial<Record<Glyph, string>> = { one: '1', two: '2', three: '3' };
export const Glyph_ = ({ icon }: { icon: Glyph }) => { const I = ICON[icon]; return <i className="glyph" aria-hidden>{I ? <I size={21} /> : NUMBER[icon]}</i>; };

/** One line of a list: a mark, a plain name, what it is, and sometimes how far you are. The same everywhere, so that it is learned once. */
export function Row({ icon, name, what, tag, href, onClick }: { icon: Glyph; name: string; what: string; tag?: string; href?: string; onClick?: () => void }) {
  const inner = <><Glyph_ icon={icon} /><span><b>{name}</b><small>{what}</small></span>{tag && <em>{tag}</em>}</>;
  return <li>{href ? <a className="entry" href={href}>{inner}</a> : <button type="button" className="entry" onClick={onClick}>{inner}</button>}</li>;
}
