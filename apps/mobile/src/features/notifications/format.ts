import { formatEventWhen } from '@dopotluck/shared';

import type { AppNotification } from './api';

export type NotificationKind = 'RSVPs' | 'Dishes' | 'Updates';

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Who/what/where for one row in the Notifications list (and push text). */
export function describe(n: AppNotification): {
  who: string;
  text: string;
  kind: NotificationKind;
  tone: 'good' | 'bad' | 'maybe' | 'info';
} {
  const d = n.data;
  const event = str(d.event_title) || 'your event';
  const name = str(d.name) || 'A guest';
  const party = Number(d.adults ?? 0) + Number(d.kids ?? 0);
  const plus = party > 1 ? ` · ${party} people` : '';
  const web = d.via === 'web' ? ' (on the web)' : '';
  switch (n.type) {
    case 'rsvp_yes':
      return { who: name, text: `is going to ${event}${plus}${web}`, kind: 'RSVPs', tone: 'good' };
    case 'rsvp_maybe':
      return { who: name, text: `said maybe to ${event}${web}`, kind: 'RSVPs', tone: 'maybe' };
    case 'rsvp_no':
      return { who: name, text: `can’t make it to ${event}${web}`, kind: 'RSVPs', tone: 'bad' };
    case 'dish_claimed':
      return {
        who: name,
        text: d.accepted
          ? `said yes to bringing ${str(d.dish)}`
          : d.changed
            ? `changed their dish to ${str(d.dish)}`
            : `will bring ${str(d.dish)}${d.category ? ` (${str(d.category)})` : ''}`,
        kind: 'Dishes',
        tone: 'info',
      };
    case 'dish_assigned':
      return d.declined
        ? {
            who: name,
            text: `can’t bring ${str(d.dish) || 'the dish you asked for'}`,
            kind: 'Dishes',
            tone: 'bad',
          }
        : {
            who: str(d.host_name) || 'The host',
            text: `asked you to bring ${str(d.dish) || `something for ${str(d.category) || 'the menu'}`} to ${event}`,
            kind: 'Dishes',
            tone: 'info',
          };
    case 'invited':
      return {
        who: str(d.host_name) || 'Someone',
        text: `invited you to ${event}${
          d.starts_at && d.timezone
            ? ` · ${formatEventWhen(str(d.starts_at), str(d.timezone))}`
            : ''
        }`,
        kind: 'Updates',
        tone: 'info',
      };
    case 'event_updated': {
      const changes = Array.isArray(d.changes) ? (d.changes as string[]) : [];
      const when =
        changes.includes('time') && d.starts_at && d.timezone
          ? `now starts ${formatEventWhen(str(d.starts_at), str(d.timezone))}`
          : `changed its ${changes.join(' and ') || 'details'}`;
      return { who: event, text: when, kind: 'Updates', tone: 'info' };
    }
    case 'event_cancelled':
      return { who: event, text: 'was cancelled', kind: 'Updates', tone: 'bad' };
    case 'post':
      return { who: event, text: `Host update: ${str(d.body)}`, kind: 'Updates', tone: 'info' };
    case 'chat': {
      const count = Number(d.count ?? 1);
      const latest = `${name}: ${str(d.body)}`;
      return {
        who: event,
        text: count > 1 ? `${count} new messages · ${latest}` : latest,
        kind: 'Updates',
        tone: 'info',
      };
    }
    case 'nudge':
      return {
        who: event,
        text: str(d.body) || 'The host could use a hand with the menu',
        kind: 'Dishes',
        tone: 'maybe',
      };
    case 'reminder':
      return {
        who: event,
        text: `is tomorrow${d.starts_at && d.timezone ? ` · ${formatEventWhen(str(d.starts_at), str(d.timezone))}` : ''}`,
        kind: 'Updates',
        tone: 'info',
      };
    default:
      return { who: event, text: 'has news', kind: 'Updates', tone: 'info' };
  }
}

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  return 'Earlier';
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
