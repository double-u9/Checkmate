'use client';
import { BellRing, CalendarPlus } from 'lucide-react';
import { useState } from 'react';
import { calendarFile, firstTime, googleLink } from '@/core/remind';
import { tr } from '@/i18n';
import { useKept } from '@/lib/keep';

/** The app has no server to send messages from, so the calendar of the phone does the reminding. */
export function Remind() {
  const [open, setOpen] = useState(false), [time, setTime] = useKept('remind:time', '19:00');
  const title = tr('The puzzle of the day is waiting'), url = () => `${location.origin}${location.pathname}#/train/daily`;
  const file = () => { const now = new Date(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([calendarFile(title, url(), firstTime(time, now), now)], { type: 'text/calendar' })); a.download = 'checkmate-puzzle.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  if (!open) return <button type="button" className="btn" onClick={() => setOpen(true)}><BellRing size={16} />Remind me every day</button>;
  return (
    <section className="remind" aria-label="Remind me every day">
      <label>At what time?<input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} /></label>
      <div className="row"><a className="btn red" target="_blank" rel="noreferrer" href="https://calendar.google.com/" onClick={(e) => { e.currentTarget.href = googleLink(title, url(), firstTime(time, new Date())); }}><CalendarPlus size={16} />Google Calendar</a><button type="button" className="btn" onClick={file}><CalendarPlus size={16} />Another calendar</button></div>
      <p className="dim">It becomes a daily event in your own calendar, so it also rings when this app is closed. Delete the event to stop it.</p>
    </section>
  );
}
