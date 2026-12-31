/** A daily appointment for the calendar of the phone, which rings also when this app is closed. */
const two = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
export function firstTime(time: string, now: Date): Date {
  const [h, m] = time.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0);
  if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}
const safe = (s: string) => s.replace(/([\\;,])/g, '\\$1');
export function calendarFile(title: string, url: string, first: Date, now: Date): string {
  const utc = new Date(now.getTime() + now.getTimezoneOffset() * 60_000);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Checkmate//Daily puzzle//EN', 'BEGIN:VEVENT', 'UID:daily-puzzle@checkmate', `DTSTAMP:${stamp(utc)}Z`, `DTSTART:${stamp(first)}`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
    `SUMMARY:${safe(title)}`, `DESCRIPTION:${safe(url)}`, `URL:${url}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${safe(title)}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
export const googleLink = (title: string, url: string, first: Date) => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title, details: url, dates: `${stamp(first)}/${stamp(new Date(first.getTime() + 300_000))}`, recur: 'RRULE:FREQ=DAILY' })}`;
