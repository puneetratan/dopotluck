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
