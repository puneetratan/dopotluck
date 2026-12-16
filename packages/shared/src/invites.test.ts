import { describe, expect, it } from 'vitest';

import { inviteMessage, inviteUrl } from './invites';

describe('invites', () => {
  it('builds the link without double slashes', () => {
    expect(inviteUrl('https://dopotluck.com/', 'abc')).toBe('https://dopotluck.com/e/abc');
  });
  it('writes the message in the event time zone', () => {
    expect(
      inviteMessage({
        title: 'Holiday Potluck',
        type: 'potluck',
        startsAt: '2026-12-19T23:30:00Z',
        timezone: 'America/New_York',
        url: 'https://dopotluck.com/e/abc',
      }),
    ).toBe(
      "You're invited to Holiday Potluck, Sat, Dec 19 · 6:30 PM! Bring a dish and RSVP here, no app needed: https://dopotluck.com/e/abc",
    );
  });
});

describe('buildIcs', () => {
  it('writes a UTC event with escaped text and a default 3-hour length', async () => {
    const { buildIcs } = await import('./invites');
    const ics = buildIcs({
      uid: 'abc',
      title: 'Potluck; with friends, yay',
      startsAt: '2026-12-19T23:30:00Z',
      location: '12 Maple Ave, Apt 4B',
      url: 'https://dopotluck.com/e/abc',
    });
    expect(ics).toContain('DTSTART:20261219T233000Z');
    expect(ics).toContain('DTEND:20261220T023000Z');
    expect(ics).toContain('SUMMARY:Potluck\\; with friends\\, yay');
    expect(ics).toContain('LOCATION:12 Maple Ave\\, Apt 4B');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
