import { describe, expect, it } from 'vitest';

import { eventInput, phoneE164, rsvpInput, webRsvpInput } from './schemas';

describe('phoneE164', () => {
  it('accepts E.164 numbers', () => {
    expect(phoneE164.safeParse('+14155550123').success).toBe(true);
    expect(phoneE164.safeParse('+919876543210').success).toBe(true);
  });
  it('rejects numbers without a country code', () => {
    expect(phoneE164.safeParse('4155550123').success).toBe(false);
    expect(phoneE164.safeParse('+0123').success).toBe(false);
  });
});

describe('eventInput', () => {
  const base = {
    type: 'potluck',
    title: 'Diwali Potluck',
    startsAt: '2027-11-07T18:00:00-05:00',
    timezone: 'America/New_York',
  };
  it('fills defaults', () => {
    const e = eventInput.parse(base);
    expect(e.addressVisibility).toBe('going');
    expect(e.allowGuestDishes).toBe(true);
    expect(e.menu).toEqual([]);
  });
  it('rejects an unknown time zone', () => {
    expect(eventInput.safeParse({ ...base, timezone: 'Mars/Olympus' }).success).toBe(false);
  });
  it('rejects an end time before the start', () => {
    const r = eventInput.safeParse({ ...base, endsAt: '2027-11-07T17:00:00-05:00' });
    expect(r.success).toBe(false);
  });
});

describe('rsvpInput', () => {
  it('allows "no" with nobody coming', () => {
    expect(rsvpInput.safeParse({ status: 'no', adults: 0 }).success).toBe(true);
  });
  it('requires at least one person for "yes"', () => {
    expect(rsvpInput.safeParse({ status: 'yes', adults: 0, kids: 0 }).success).toBe(false);
  });
  it('caps head counts like the database does', () => {
    expect(rsvpInput.safeParse({ status: 'yes', adults: 51 }).success).toBe(false);
  });
});

describe('webRsvpInput', () => {
  it('only accepts tokens in the database format', () => {
    const rsvp = { status: 'yes' };
    expect(webRsvpInput.safeParse({ token: 'a'.repeat(32), rsvp }).success).toBe(true);
    expect(webRsvpInput.safeParse({ token: '../etc/passwd', rsvp }).success).toBe(false);
  });
});
