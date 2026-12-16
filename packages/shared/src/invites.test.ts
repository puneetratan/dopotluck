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
