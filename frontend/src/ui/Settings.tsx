'use client';
import { Brush, Smile } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { makeBackup, readBackup } from '@/lib/backup';
import type { Part } from '@/core/features';
import { go } from '@/lib/route';
import { levelNow } from '@/lib/level';
import { EARNED, updateSettings, useLangFailed, useSettings, type Settings } from '@/lib/settings';
import { solvedDays, useProgress } from '@/lib/train';
import { Dialog } from './Dialog';
import { Pick } from './Pick';

function Choice<K extends keyof Settings>({ name, title, options, locked, note }: { name: K; title: string; options: [Settings[K], string][]; locked?: (v: Settings[K]) => boolean; note?: string }) {
  const now = useSettings()[name];
  return <Pick name={name} title={title} note={note} value={String(now)} onPick={(v) => updateSettings({ [name]: v })}
    options={options.map(([v, text]) => ({ value: String(v), text, lang: name === 'lang' ? String(v) : undefined, look: name === 'theme' ? String(v) : undefined, locked: locked?.(v) }))} />;
}
function Switch({ name, title }: { name: 'sound' | 'coords' | 'live' | 'mood' | 'music'; title: string }) {
  const on = useSettings()[name];
  return <label className="flip"><span>{title}</span><input type="checkbox" role="switch" checked={on} onChange={() => updateSettings({ [name]: !on })} /><i aria-hidden /></label>;
}

/** Everything stays in this browser, so the way to another one is a file. */
function Backup() {
  const file = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState('');
  const save = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([makeBackup()], { type: 'application/json' }));
    a.href = url; a.download = `checkmate-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000); setSaid('The backup file is saved.');
  };
  return (
    <div className="backup"><b>Your games and progress</b>
      <p className="dim">They stay in this browser. A backup file takes them to another one.</p>
      <div className="row"><button type="button" className="btn" onClick={save}>Save a backup</button><button type="button" className="btn" onClick={() => file.current?.click()}>Open a backup</button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (f) void f.text().then((t) => { readBackup(t); location.reload(); }).catch((x: Error) => setSaid(x.message));
      }} />
      {said && <p role="status">{said}</p>}
    </div>
  );
}
/** Whether the app would open with no connection. */
function Offline() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const look = async () => { try { const names = await caches.keys(); if (live) setReady(names.some((n) => n.startsWith('checkmate-')) && !!(await navigator.serviceWorker.getRegistration())?.active); } catch { if (live) setReady(false); } };
    void look(); const t = setInterval(() => void look(), 3000);
    return () => { live = false; clearInterval(t); };
  }, []);
  return ready === null ? null : <p className="dim" role="status">{ready ? 'Saved on this device. It opens with no connection.' : 'Not saved for use with no connection yet. Keep this page open for a moment.'}</p>;
}

/** The looks of the board. Some of them have to be earned. */
function Looks() {
  const p = useProgress(), [n] = useState(() => levelNow(p, solvedDays(p)));
  const next = EARNED.find((e) => e[2] > n);
  return <Choice name="theme" title="Board look" options={[['red', 'Red'], ['ink', 'Ink'], ['paper', 'Paper'], ...EARNED.map((e): [Settings['theme'], string] => [e[0], e[1]])]}
    locked={(v) => EARNED.some((e) => e[0] === v && e[2] > n)} note={next ? `You are at level ${n}. ${next[1]} opens at level ${next[2]}.` : undefined} />;
}

/** Children find the way in easily, and the way out needs a grown-up. */
function Kids() {
  const { kids } = useSettings();
  return (
    <div className="backup"><b>Kids mode</b>
      <p className="dim">The pieces get faces, lessons come first and are read aloud, and online play with others is closed.</p>
      <button type="button" className="btn" aria-pressed={kids} onClick={() => { updateSettings({ kids: !kids }); if (!kids) go('learn'); }}><Smile size={18} />{kids ? 'Turn kids mode off' : 'Turn kids mode on'}</button>
    </div>
  );
}
function Gate({ onClose, onPass }: { onClose: () => void; onPass: () => void }) {
  const [[a, b]] = useState(() => [6 + Math.floor(Math.random() * 4), 12 + Math.floor(Math.random() * 7)]), [text, setText] = useState(''), [no, setNo] = useState(false);
  return (
    <Dialog title="For grown-ups" onClose={onClose}>
      <form className="settings" onSubmit={(e) => { e.preventDefault(); if (Number(text) === a * b) onPass(); else { setNo(true); setText(''); } }}>
        <label className="gate"><span>{`What is ${a} times ${b}?`}</span><input value={text} onChange={(e) => setText(e.target.value)} inputMode="numeric" autoComplete="off" autoFocus /></label>
        {no && <p className="error" role="alert">That is not it. Ask a grown-up.</p>}
        <button className="btn red">Open the settings</button>
      </form>
    </Dialog>
  );
}

const PARTS: [Part, string][] = [['language', 'Language'], ['look', 'Look'], ['sound', 'Sound'], ['play', 'Play and review'], ['ease', 'Comfort'], ['kids', 'Kids'], ['data', 'Your data']];

/** The settings in parts, each with its name. `at` opens the sheet at one of them. */
export function SettingsSheet({ onClose, at }: { onClose: () => void; at?: Part }) {
  const { lang, kids } = useSettings(), failed = useLangFailed();
  const [passed, setPassed] = useState(!kids), box = useRef<HTMLDivElement>(null);
  const show = (p: Part) => box.current?.querySelector(`[data-part="${p}"]`)?.scrollIntoView({ block: 'start' });
  useEffect(() => { if (at && passed) show(at); }, [at, passed]);
  if (!passed) return <Gate onClose={onClose} onPass={() => setPassed(true)} />;
  const inside: Record<Part, React.ReactNode> = {
    language: <>
      <Choice name="lang" title="Language" options={[['en', 'English'], ['ar', 'العربية'], ['tr', 'Türkçe'], ['fa', 'فارسی'], ['ckb', 'کوردی']]} />
      {failed && <p className="error" role="alert">This language could not be fetched. Check your connection.</p>}
      {lang !== 'en' && lang !== 'ar' && <p className="dim">Nobody who grew up with this language has checked it yet. If something sounds wrong, it is.</p>}
      {lang === 'ar' && <Choice name="voice" title="Move explanations" options={[['written', 'Written Arabic'], ['iraqi', 'Iraqi']]} />}</>,
    look: <>
      <Looks />
      <Choice name="view" title="Board view" options={[['flat', 'Flat'], ['solid', 'Solid, in 3D']]} note="In 3D, pieces that you drew keep their colours but not their shape." />
      <a className="btn" href="#/pieces" onClick={onClose}><Brush size={18} />Design your own pieces</a>
      <Switch name="coords" title="Letters and numbers on the board" />
      <Switch name="mood" title="Light and cracks show who is winning" /></>,
    sound: <>
      <Switch name="sound" title="Sound and vibration" />
      <Switch name="music" title="Tense music while you play" /></>,
    play: <>
      <Switch name="live" title="Rate my moves as I play" />
      <Choice name="depth" title="Review strength" options={[['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep']]} /></>,
    ease: <>
      <Choice name="motion" title="Motion" options={[['full', 'Full'], ['calm', 'Calm']]} />
      <Choice name="sight" title="Colour" options={[['red', 'Red'], ['blue', 'Blue, for colour blindness']]} />
      <Choice name="hand" title="One hand" options={[['off', 'Off'], ['right', 'Right'], ['left', 'Left']]} note="On a phone, a button near your thumb brings the top of the screen down." /></>,
    kids: <Kids />,
    data: <><Backup /><Offline /></>,
  };
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="settings parts" ref={box}>
        <div className="chips">{PARTS.map(([id, name]) => <button key={id} type="button" onClick={() => show(id)}>{name}</button>)}</div>
        {PARTS.map(([id, name]) => <section key={id} data-part={id} aria-label={name}>{id !== 'kids' && id !== 'language' && <h3>{name}</h3>}{inside[id]}</section>)}
      </div>
    </Dialog>
  );
}
