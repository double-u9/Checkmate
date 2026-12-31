'use client';
import { useEffect, useRef, useState } from 'react';
import { makeBackup, readBackup } from '@/lib/backup';
import { updateSettings, useSettings, type Settings } from '@/lib/settings';
import { Dialog } from './Dialog';

function Choice<K extends keyof Settings>({ name, title, options }: { name: K; title: string; options: [Settings[K], string][] }) {
  const now = useSettings()[name];
  return (
    <fieldset className="pick"><legend>{title}</legend><div>
      {options.map(([v, text]) => <label key={String(v)} lang={v === 'ar' ? 'ar' : undefined}><input type="radio" name={name} checked={now === v} onChange={() => updateSettings({ [name]: v })} />{name === 'theme' && <i data-look={v} aria-hidden />}<span>{text}</span></label>)}
    </div></fieldset>
  );
}
function Switch({ name, title }: { name: 'sound' | 'coords' | 'live'; title: string }) {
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

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { lang } = useSettings();
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="settings">
        <Choice name="lang" title="Language" options={[['en', 'English'], ['ar', 'العربية']]} />
        {lang === 'ar' && <Choice name="voice" title="Move explanations" options={[['written', 'Written Arabic'], ['iraqi', 'Iraqi']]} />}
        <Choice name="theme" title="Board look" options={[['red', 'Red'], ['ink', 'Ink'], ['paper', 'Paper']]} />
        <Choice name="motion" title="Motion" options={[['full', 'Full'], ['calm', 'Calm']]} />
        <Choice name="depth" title="Review strength" options={[['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep']]} />
        <Switch name="sound" title="Sound and vibration" />
        <Switch name="coords" title="Letters and numbers on the board" />
        <Switch name="live" title="Rate my moves as I play" />
        <Backup />
        <Offline />
      </div>
    </Dialog>
  );
}
