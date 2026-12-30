'use client';
import { Camera, Download, Home as HomeIcon, LayoutGrid, Search, Swords, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BASE_PATH } from '@/lib/engine';
import { findGame, gameFromCode, ImportError, type Game } from '@/lib/games';
import { useRoute } from '@/lib/route';
import { updateSettings, useSettings, type BoardTheme } from '@/lib/settings';
import { PieceDefs } from '@/ui/Badge';
import { BoardView } from './BoardView';
import { Home } from './Home';
import { PlayView } from './Play';
import { ReviewView } from './Review';
import { ScanView } from './Scan';
import { ScoutView } from './Scout';

const TABS = [
  { to: '', label: 'Review', icon: HomeIcon, on: ['', 'review', 'g'] },
  { to: 'play', label: 'Play', icon: Swords, on: ['play'] },
  { to: 'scan', label: 'Scan', icon: Camera, on: ['scan'] },
  { to: 'board', label: 'Board', icon: LayoutGrid, on: ['board'] },
  { to: 'scout', label: 'Scout', icon: Search, on: ['scout'] },
];
const THEMES: { id: BoardTheme; label: string }[] = [{ id: 'red', label: 'Red board' }, { id: 'ink', label: 'Ink board' }, { id: 'paper', label: 'Paper board' }];

function open(id: string, code?: string): { game?: Game; error?: string } {
  try { const game = code ? gameFromCode(code) : findGame(id); return game ? { game } : { error: 'This game is no longer saved in this browser.' }; }
  catch (e) { return { error: e instanceof ImportError ? e.message : 'This game could not be opened.' }; }
}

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

export function App() {
  const route = useRoute();
  const { theme, sound } = useSettings();
  const [view, ...rest] = (route ?? '').split('/');
  const arg = rest.join('/');
  const install = useInstall();
  const found = useMemo(() => (view === 'review' ? open(arg) : view === 'g' ? open('', arg) : null), [view, arg]);

  // The opening plays once, when the page loads. Later visits to a screen start at once.
  useEffect(() => { const t = setTimeout(() => { document.documentElement.dataset.ready = ''; }, 1500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${BASE_PATH}/sw.js`).catch(() => undefined);
  }, []);

  return (
    <>
      <PieceDefs />
      <div className="curtain" aria-hidden><i /><i /><svg viewBox="0 0 40 40"><path d="M0 0h40v40H0z" fill="var(--paper)" /><path d="M40 0v40L6 0z" fill="var(--red)" /><path d="M11 32l6-13-6-7h10l9 9-7 2 4 9z" fill="var(--ink)" /></svg></div>
      <div key={view} className="wipe" aria-hidden />
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="top">
        <a href="#/" className="logo" aria-label="Checkmate, home"><svg viewBox="0 0 40 40" aria-hidden><path d="M0 0h40v40H0z" fill="var(--paper)" /><path d="M40 0v40L6 0z" fill="var(--red)" /><path d="M11 32l6-13-6-7h10l9 9-7 2 4 9z" fill="var(--ink)" /></svg>Checkmate</a>
        <nav aria-label="Main">
          {TABS.map((t) => <a key={t.label} href={`#/${t.to}`} aria-current={t.on.includes(view) ? 'page' : undefined}><t.icon size={20} /><span>{t.label}</span></a>)}
        </nav>
        <div className="prefs">
          {install && <button className="install" onClick={install}><Download size={16} />Install</button>}
          <button className="swatch" data-theme={theme} aria-label={`${THEMES.find((t) => t.id === theme)!.label}. Change board`} title="Change board"
            onClick={() => updateSettings({ theme: THEMES[(THEMES.findIndex((t) => t.id === theme) + 1) % 3].id })}><i /><i /><i /><i /></button>
          <button className="icon" onClick={() => updateSettings({ sound: !sound })} aria-pressed={sound} aria-label="Sound" title="Sound">{sound ? <Volume2 size={20} /> : <VolumeX size={20} />}</button>
        </div>
      </header>
      <main id="main" tabIndex={-1} data-view={view || 'home'}>
        {route === null ? null
          : found ? (found.game ? <ReviewView key={found.game.id} game={found.game} /> : <div className="notice" role="alert"><h1>Nothing to review</h1><p>{found.error}</p><a className="btn red" href="#/">Bring in a game</a></div>)
            : view === 'play' ? <PlayView start={arg ? decodeURIComponent(arg) : undefined} key={arg} />
              : view === 'board' ? <BoardView start={arg ? decodeURIComponent(arg) : undefined} key={arg} />
                : view === 'scan' ? <ScanView />
                  : view === 'scout' ? <ScoutView />
                    : <Home />}
      </main>
    </>
  );
}
