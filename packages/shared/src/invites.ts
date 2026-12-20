import { brand } from './brand';
import { formatEventWhen } from './format';
import type { EventType } from './enums';

/** Public link a guest opens to RSVP, e.g. https://dopotluck.com/e/<token>. */
export function inviteUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/e/${token}`;
}

/** The text that goes in the SMS / chat / email. */
export function inviteMessage(e: {
  title: string;
  type: EventType;
  startsAt: string;
  timezone: string;
  url: string;
}): string {
  const when = formatEventWhen(e.startsAt, e.timezone);
  const verb = e.type === 'potluck' ? 'Bring a dish and RSVP' : 'RSVP';
  return `You're invited to ${e.title}, ${when}! ${verb} here, no app needed: ${e.url}`;
}

export const inviteEmailSubject = (title: string) => `You're invited: ${title} · ${brand.name}`;

const icsDate = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
const icsText = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');

/** An .ics file for "Add to calendar". Times are UTC, so every calendar shows them correctly. */
export function buildIcs(e: {
  uid: string;
  title: string;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  description?: string | null;
  url: string;
}): string {
  const start = new Date(e.startsAt);
  const end = e.endsAt ? new Date(e.endsAt) : new Date(start.getTime() + 3 * 3600 * 1000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//dopotluck//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${e.uid}@${brand.domain}`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsText(e.title)}`,
    e.location ? `LOCATION:${icsText(e.location)}` : null,
    `DESCRIPTION:${icsText([e.description, `RSVP and menu: ${e.url}`].filter(Boolean).join('\n\n'))}`,
    `URL:${e.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return lines.join('\r\n') + '\r\n';
}
