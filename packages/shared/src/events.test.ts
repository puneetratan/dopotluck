import { describe, expect, it } from 'vitest';

import { partyOptionsFromRow, partyOptionsToRow, toCreateEventPayload } from './events';
import { formatEventWhen, menuSummary, suggestStart } from './format';
import { eventInput } from './schemas';
import { motifPath, themeMotifs } from './themes';

describe('party options', () => {
  it('round-trips between app and database shapes', () => {
    const o = { allowPlusOnes: true, showGuestList: false, dressCode: 'Sparkle', countdown: true };
    expect(partyOptionsToRow(o)).toEqual({
      allow_plus_ones: true,
      show_guest_list: false,
      dress_code: 'Sparkle',
      countdown: true,
    });
    expect(partyOptionsFromRow(partyOptionsToRow(o))).toEqual(o);
  });
  it('defaults when a template has no options', () => {
    expect(partyOptionsFromRow({})).toEqual({ allowPlusOnes: false, showGuestList: true });
  });
});

describe('toCreateEventPayload', () => {
  it('maps a validated event to the database function input', () => {
    const e = eventInput.parse({
      type: 'party',
      title: 'NYE',
      startsAt: '2027-12-31T21:00:00-05:00',
      timezone: 'America/New_York',
    });
    expect(toCreateEventPayload(e)).toMatchObject({
      type: 'party',
      status: 'published',
      address_visibility: 'going',
      allow_guest_dishes: true,
      party_options: { allow_plus_ones: false, show_guest_list: true },
      menu: [],
    });
  });
});

describe('formatEventWhen', () => {
  it('formats in the event time zone, not the viewer’s', () => {
    const at = '2026-12-19T23:30:00Z';
    expect(formatEventWhen(at, 'America/New_York')).toBe('Sat, Dec 19 · 6:30 PM');
    expect(formatEventWhen(at, 'Asia/Kolkata')).toBe('Sun, Dec 20 · 5:00 AM');
  });
});

describe('menuSummary', () => {
  it('summarises slots', () => {
    expect(
      menuSummary([
        { name: 'Mains', slots: 3 },
        { name: 'Drinks', slots: 0 },
        { name: 'Sides', slots: 2 },
      ]),
    ).toBe('5 slots · Mains 3 · Sides 2');
    expect(menuSummary([])).toBe('No dish slots');
  });
});

describe('suggestStart', () => {
  it('picks a Saturday at least 5 days out, at the template time', () => {
    const wed = new Date(2026, 11, 16, 10, 0); // Wed Dec 16
    const s = suggestStart(wed, '18:30:00');
    expect([s.getDay(), s.getDate(), s.getHours(), s.getMinutes()]).toEqual([6, 26, 18, 30]);
    const mon = new Date(2026, 11, 14, 10, 0); // Mon Dec 14 -> Sat Dec 19
    expect(suggestStart(mon, null).getDate()).toBe(19);
  });
});

describe('theme motifs', () => {
  it('falls back to the pot icon', () => {
    expect(motifPath('nope')).toBe(themeMotifs.pot);
  });
});

describe('dishes', () => {
  it('maps a dish to columns', async () => {
    const { dishInput } = await import('./schemas');
    const { toDishColumns } = await import('./events');
    const d = dishInput.parse({ name: ' Samosas ', serves: 12, dietTags: ['vegetarian'] });
    expect(toDishColumns(d)).toEqual({
      name: 'Samosas',
      description: null,
      serves: 12,
      diet_tags: ['vegetarian'],
      allergens: [],
    });
    expect(dishInput.safeParse({ name: 'X', dietTags: ['paleo'] }).success).toBe(false);
  });

  it('spots similar dishes', async () => {
    const { findSimilarDish } = await import('./events');
    const menu = [{ name: 'Mushroom lasagna' }, { name: null }, { name: 'Gulab jamun' }];
    expect(findSimilarDish('Veggie lasagna', menu)?.name).toBe('Mushroom lasagna');
    expect(findSimilarDish('Samosas', menu)).toBeNull();
    expect(findSimilarDish('pie', menu)).toBeNull();
  });
});

describe('toEventUpdate', () => {
  const base = {
    type: 'potluck',
    title: 'Potluck',
    startsAt: '2027-11-07T18:00:00-05:00',
    timezone: 'America/New_York',
  } as const;
  it('keeps the stored map position when the address was not re-picked', async () => {
    const { toEventUpdate } = await import('./events');
    const u = toEventUpdate(eventInput.parse({ ...base, address: '12 Maple Ave' }));
    expect('lat' in u).toBe(false);
  });
  it('writes a newly picked place and clears it with the address', async () => {
    const { toEventUpdate } = await import('./events');
    const picked = toEventUpdate(
      eventInput.parse({
        ...base,
        address: '1 Main St',
        place: { lat: 1, lng: 2, countryCode: 'US' },
      }),
    );
    expect(picked).toMatchObject({ lat: 1, lng: 2, country_code: 'US' });
    expect(toEventUpdate(eventInput.parse(base))).toMatchObject({ lat: null, lng: null });
  });
});
