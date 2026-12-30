'use client';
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

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const { lang } = useSettings();
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="settings">
        <Choice name="lang" title="Language" options={[['en', 'English'], ['ar', 'العربية']]} />
        {lang === 'ar' && <p className="dim">Move explanations are still in English.</p>}
        <Choice name="theme" title="Board look" options={[['red', 'Red'], ['ink', 'Ink'], ['paper', 'Paper']]} />
        <Choice name="motion" title="Motion" options={[['full', 'Full'], ['calm', 'Calm']]} />
        <Choice name="depth" title="Review strength" options={[['quick', 'Quick'], ['standard', 'Standard'], ['deep', 'Deep']]} />
        <Switch name="sound" title="Sound and vibration" />
        <Switch name="coords" title="Letters and numbers on the board" />
        <Switch name="live" title="Rate my moves as I play" />
        <p className="dim">Your choices stay in this browser.</p>
      </div>
    </Dialog>
  );
}
