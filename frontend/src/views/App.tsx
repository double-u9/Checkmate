'use client';
import '@/app/find.css';
import { ArrowLeft, Castle, ChevronsDown, Download, GraduationCap, Home as HomeIcon, LayoutGrid, Menu, Puzzle, ScanSearch, SlidersHorizontal, Swords, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BASE_PATH } from '@/lib/engine';
import { findGame, gameFromCode, ImportError, type Game } from '@/lib/games';
import { keep, recall } from '@/lib/keep';
import { useRoute } from '@/lib/route';
import { useJob } from '@/lib/useReview';
import { updateSettings, useSettings } from '@/lib/settings';
import { PieceDefs } from '@/ui/Badge';
import { SettingsSheet } from '@/ui/Settings';
import { Dock } from '@/ui/Dock';
import { Ways } from '@/ui/Ways';
import type { Part } from '@/core/features';
import { BoardView } from './BoardView';
import { BringView } from './Bring';
import { AboutView, Home } from './Home';
import { MoreView } from './More';
import { useOnline, wakeUp } from '@/lib/online/online';
import { Closed, OnlineLayer, OnlineView, WatchView } from './Online';
import { EmbedView } from './Embed';
import { PiecesView } from './Pieces';
import { PlayView } from './Play';
import { ReviewView } from './Review';
import { ScanView } from './Scan';
import { ScoutView } from './Scout';
import { MeView } from './Me';
import { TowerView } from './Tower';
import { OpeningsView } from './Openings';
import { YearView } from './Year';
import { TermsView } from '@/ui/Terms';
import { TrainView } from './Train';
import { LearnView } from './Learn';
import { FollowView } from './Follow';
import { WoodView } from './Wood';
import { NotesView } from './Notes';

const TABS = [
  { to: '', label: 'Home', icon: HomeIcon, on: [''] },
  { to: 'play', label: 'Play', icon: Swords, on: ['play', 'online', 'watch', 'tower'] },
  { to: 'train', label: 'Puzzles', icon: Puzzle, on: ['train'] },
  { to: 'learn', label: 'Learn', icon: GraduationCap, on: ['learn', 'openings', 'terms'] },
  { to: 'review', label: 'Review', icon: ScanSearch, on: ['review', 'g', 'scan', 'follow', 'wood', 'notes', 'board', 'scout'] },
  { to: 'more', label: 'More', icon: Menu, on: ['more', 'me', 'year', 'pieces', 'about'] },
];

/** What children get: lessons first, and nobody they do not know. */
const KIDS = [
  { to: 'learn', label: 'Learn', icon: GraduationCap, on: ['', 'learn', 'pieces', 'terms'] },
  { to: 'play', label: 'Play', icon: Swords, on: ['play', 'openings'] },
  { to: 'tower', label: 'Tower', icon: Castle, on: ['tower'] },
  { to: 'train', label: 'Puzzles', icon: Puzzle, on: ['train'] },
  { to: 'board', label: 'Board', icon: LayoutGrid, on: ['board', 'scan', 'follow', 'wood', 'notes', 'review', 'g', 'me', 'year'] },
];
const CLOSED = ['online', 'watch', 'scout'];

const tabOf = (view: string) => TABS.find((t) => t.on.includes(view))?.to ?? '';
const place = (view: string) => TABS.findIndex((t) => t.on.includes(view));
/** A tab brings you back to the game or the lesson that you were in the middle of, and otherwise to its first screen. */
const backTo = (to: string, left?: string) => (left && left.includes('/') && tabOf(left.split('/')[0]) === to ? left : to);
/** Where each tab was left, and the screen that led to the board. */
interface Trail { at: Record<string, string>; from?: string; way?: 'left' | 'right' }
function follow(old: Trail, was: string, now: string): Trail {
  const view = now.split('/')[0], before = was.split('/')[0];
  const led = ['board', 'play'].includes(view) && ((['review', 'g'].includes(before) && was.includes('/')) || (['scan', 'train'].includes(before) && now.includes('/')));
  const step = place(view) - place(before);
  return { way: step < 0 ? 'left' : step > 0 ? 'right' : undefined, at: { ...old.at, [tabOf(view)]: now }, from: led ? was : ['board', 'play'].includes(view) ? old.from : undefined };
}

function open(id: string, code?: string): { game?: Game; error?: string } {
  try { const game = code ? gameFromCode(code) : findGame(id); return game ? { game } : { error: 'This game is no longer saved in this browser.' }; }
  catch (e) { return { error: e instanceof ImportError ? e.message : 'This game could not be opened.' }; }
}

/** A link may name a move as well. The game opens there. */
function at(found: { game?: Game; error?: string }, ply?: string) {
  if (found.game && ply && /^\d{1,3}$/.test(ply)) { keep(`review:${found.game.id}:ply`, Math.min(Number(ply), found.game.plies)); keep(`review:${found.game.id}:tab`, 'coach'); }
  return found;
}

/** The opening is another one in the morning, by day, in the evening and at night. */
const hourOf = (h: number) => (h < 5 || h >= 21 ? 'night' : h < 11 ? 'dawn' : h < 17 ? 'day' : 'dusk');

/** Browsers that can install the app hand over this event. It works once. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };
function useInstall() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setEvent(e as InstallEvent); };
    const done = () => setEvent(null);
    addEventListener('beforeinstallprompt', keep); addEventListener('appinstalled', done);
    return () => { removeEventListener('beforeinstallprompt', keep); removeEventListener('appinstalled', done); };
  }, []);
  return event && (() => { setEvent(null); void event.prompt(); });
}

/** For one hand: brings the top of the screen down to the thumb, and lets it go back up. */
function Reach() {
  const [low, setLow] = useState(false);
  useEffect(() => { const d = document.documentElement.dataset; if (low) d.low = ''; else delete d.low; return () => { delete d.low; }; }, [low]);
  return <button type="button" className="reach" aria-pressed={low} aria-label="Bring the top down" onClick={() => setLow(!low)}><ChevronsDown size={24} /></button>;
}

export function App() {
  const route = useRoute();
  const { sound, lang, voice, hand, kids } = useSettings();
  const [tuning, setTuning] = useState<Part | true | false>(false);
  const [view, ...rest] = (route ?? '').split('/');
  const arg = rest.join('/');
  const [trail, setTrail] = useState<Trail>({ at: {} });
  const [seen, setSeen] = useState<string | null>(null);
  if (route !== null && seen !== route) { setSeen(route); setTrail(follow(seen === null ? recall<Trail>('trail') ?? { at: {} } : trail, seen ?? route, route)); }
  useEffect(() => { if (seen !== null && !seen.startsWith('embed')) keep('trail', trail); }, [trail, seen]);
  const job = useJob();
  const { table } = useOnline(), shut = !!table && !table.over && !table.watching && !table.daily && !['', 'online', 'more', 'about'].includes(view) && !kids;
  const tabs = kids ? KIDS : TABS;
  useEffect(wakeUp, []);
  const install = useInstall();
  const found = useMemo(() => (view === 'review' && arg ? open(arg) : view === 'g' ? at(open('', rest[0]), rest[1]) : null), [view, arg, rest[0], rest[1]]);

  const tab = kids ? undefined : TABS.find((t) => t.on.includes(view)), led = trail.from !== undefined && !(job?.state.status === 'working' && trail.from.includes(job.id)) && ['board', 'play'].includes(view);
  // On a phone the screens below a section show the way back to it, in the place of the name.
  const up = tab?.to && route !== tab.to && !led ? tab : undefined;

  // The opening plays once, when the page loads. Later visits to a screen start at once.
  useEffect(() => { document.documentElement.dataset.hour = hourOf(new Date().getHours()); const t = setTimeout(() => { document.documentElement.dataset.ready = ''; }, 1500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch(() => undefined);
  }, []);

  if (view === 'embed') return <><PieceDefs /><EmbedView what={arg} key={arg} /></>;
  return (
    <>
      <PieceDefs />
      {tuning && <SettingsSheet at={tuning === true ? undefined : tuning} onClose={() => setTuning(false)} />}
      <div className="curtain" aria-hidden><i /><i /><svg viewBox="0 0 40 40"><path d="M0 0h40v40H0z" fill="var(--paper)" /><path d="M40 0v40L6 0z" fill="var(--red)" /><path d="M11 32l6-13-6-7h10l9 9-7 2 4 9z" fill="var(--ink)" /></svg></div>
      <div key={view} className="wipe" data-way={trail.way} aria-hidden />
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="top" data-up={up ? '' : undefined}>
        <a href="#/" className="logo" aria-label="Checkmate, home"><svg viewBox="0 0 40 40" aria-hidden><path d="M0 0h40v40H0z" fill="var(--paper)" /><path d="M40 0v40L6 0z" fill="var(--red)" /><path d="M11 32l6-13-6-7h10l9 9-7 2 4 9z" fill="var(--ink)" /></svg><span>Checkmate</span></a>
        {up && <a className="up" href={`#/${up.to}`}><ArrowLeft size={18} aria-hidden />{up.label}</a>}
        <Dock key={kids ? 'kids' : 'all'} sections={tabs.map((t) => ({ label: t.label, icon: t.icon, current: t.on.includes(view), href: `#/${t.on.includes(view) || kids ? t.to : backTo(t.to, trail.at[t.to])}` }))} />
        <div className="prefs">
          {install && <button className="install" onClick={install}><Download size={16} />Install</button>}
          <button className="icon" onClick={() => updateSettings({ sound: !sound })} aria-pressed={sound} aria-label="Sound" title="Sound">{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
          <button className="icon" onClick={() => setTuning(true)} aria-label="Settings" title="Settings"><SlidersHorizontal size={20} /></button>
        </div>
      </header>
      {job?.state.status === 'working' && !arg.startsWith(job.id) && <a className="working-on" href={`#/review/${job.id}`} style={{ ['--done' as string]: job.state.done / job.state.total }}>Your review is still running, {Math.round((job.state.done / job.state.total) * 100)}%</a>}
      {led && <a className="way-back" href={`#/${trail.from}`}><ArrowLeft size={18} />{trail.from!.startsWith('scan') ? 'Back to your picture' : trail.from!.startsWith('train') ? 'Back to the puzzle' : 'Back to your review'}</a>}
      {hand !== 'off' && <Reach />}
      {!kids && <OnlineLayer here={view === 'online' || view === 'watch'} />}
      <main id="main" tabIndex={-1} data-way={trail.way} key={`${view || 'home'} ${lang} ${voice} ${kids}`} data-view={view || 'home'}>
        {route === null ? null : kids && CLOSED.includes(view) ? <div className="notice"><h1>This part is closed</h1><p>Kids mode has no online play and no strangers. A grown-up can open it in the settings.</p><a className="btn red" href="#/learn">Back to the lessons</a></div> : shut ? <Closed />
          : view === 'online' ? <OnlineView code={arg || undefined} />
          : view === 'watch' ? <WatchView code={arg} />
          : found ? (found.game ? <ReviewView key={found.game.id} game={found.game} /> : <div className="notice" role="alert"><h1>Nothing to review</h1><p>{found.error}</p><a className="btn red" href="#/review">Bring in a game</a></div>)
            : view === 'play' ? <PlayView start={arg ? decodeURIComponent(arg) : undefined} key={arg} />
              : view === 'train' ? <TrainView what={arg || undefined} key={arg} />
              : view === 'review' ? <BringView />
              : view === 'more' && !kids ? <MoreView onSettings={setTuning} />
              : view === 'about' ? <AboutView />
              : view === 'me' ? <MeView />
              : view === 'openings' ? <OpeningsView what={arg} key={arg} />
              : view === 'pieces' ? <PiecesView />
              : view === 'learn' || (kids && ['', 'more'].includes(view)) ? <LearnView what={arg || undefined} key={arg} />
              : view === 'terms' ? <><Ways of="learn" now="terms" /><TermsView /></>
              : view === 'year' ? <YearView year={arg} key={arg} />
              : view === 'tower' ? <TowerView floor={arg || undefined} />
              : view === 'board' ? <>{!arg && !led && <Ways of="review" now="board" />}<BoardView start={arg ? decodeURIComponent(arg) : undefined} key={arg} /></>
                : view === 'scan' ? <ScanView shared={arg === 'shared'} />
                  : view === 'follow' ? <FollowView />
                  : view === 'wood' ? <WoodView />
                  : view === 'notes' ? <NotesView />
                  : view === 'scout' ? <ScoutView />
                    : <Home />}
      </main>
    </>
  );
}
