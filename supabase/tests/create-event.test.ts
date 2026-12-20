import type { PGlite } from '@electric-sql/pglite';
import { toCreateEventPayload, type EventInput } from '@dopotluck/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, createUser, freshDb, ids } from './helpers';

let db: PGlite;

const input: EventInput = {
  type: 'potluck',
  title: 'Diwali Potluck',
  description: 'Bring a dish!',
  templateId: 'diwali-potluck',
  themeId: 'lights',
  startsAt: '2027-11-07T23:00:00.000Z',
  timezone: 'America/New_York',
  locationName: 'Maple Ave area',
  address: '12 Maple Ave',
  addressVisibility: 'going',
  allowGuestDishes: true,
  partyOptions: { showGuestList: true, allowPlusOnes: false },
  menu: [
    { name: 'Snacks', slots: 4 },
    { name: 'Mains', slots: 3 },
    { name: 'Sweets', slots: 0 },
  ],
};

const create = (user: string | null, payload: unknown) =>
  as<{ id: string }>(db, user, `select create_event($1::jsonb) as id`, [JSON.stringify(payload)]);

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya' });
  await createUser(db, ids.stranger, { name: 'Stranger' });
});

describe('create_event', () => {
  it('creates the event, categories in order, and one open slot per dish', async () => {
    const [row] = await create(ids.host, toCreateEventPayload(input));
    const id = row!.id;

    const [event] = await as<Record<string, unknown>>(
      db,
      ids.host,
      `select host_id, status, title, timezone, location_name, party_options from events where id = $1`,
      [id],
    );
    expect(event).toMatchObject({
      host_id: ids.host,
      status: 'published',
      title: 'Diwali Potluck',
      timezone: 'America/New_York',
      location_name: 'Maple Ave area',
      party_options: { show_guest_list: true, allow_plus_ones: false },
    });

    const cats = await as<{ name: string; slot_count: number; open: number }>(
      db,
      ids.host,
      `select c.name, c.slot_count,
              (select count(*)::int from menu_items m where m.category_id = c.id and m.name is null and m.claimed_by is null) as open
       from menu_categories c where c.event_id = $1 order by c.sort`,
      [id],
    );
    expect(cats).toEqual([
      { name: 'Snacks', slot_count: 4, open: 4 },
      { name: 'Mains', slot_count: 3, open: 3 },
      { name: 'Sweets', slot_count: 0, open: 0 },
    ]);

    const [addr] = await as<{ address: string }>(
      db,
      ids.host,
      `select address from event_address($1)`,
      [id],
    );
    expect(addr!.address).toBe('12 Maple Ave');
  });

  it('stores the place picked from a suggestion', async () => {
    const [row] = await create(
      ids.host,
      toCreateEventPayload({
        ...input,
        place: { lat: 40.7128, lng: -74.006, city: 'New York', countryCode: 'us' },
      }),
    );
    const { rows } = await db.query<{ lat: number; city: string; country_code: string }>(
      `select lat, city, country_code from events where id = $1`,
      [row!.id],
    );
    expect(rows[0]).toEqual({ lat: 40.7128, city: 'New York', country_code: 'US' });
  });

  it('always makes the caller the host', async () => {
    const [row] = await create(ids.stranger, { ...toCreateEventPayload(input), host_id: ids.host });
    const [event] = await as<{ host_id: string }>(
      db,
      ids.stranger,
      `select host_id from events where id = $1`,
      [row!.id],
    );
    expect(event!.host_id).toBe(ids.stranger);
  });

  it('is all or nothing', async () => {
    const before = await db.query<{ n: number }>(`select count(*)::int as n from events`);
    const bad = {
      ...toCreateEventPayload(input),
      menu: [
        { name: 'Mains', slots: 3 },
        { name: '', slots: 2 },
      ],
    };
    await expect(create(ids.host, bad)).rejects.toThrow(/needs a name/);
    const after = await db.query<{ n: number }>(`select count(*)::int as n from events`);
    expect(after.rows[0]!.n).toBe(before.rows[0]!.n);
  });

  it('rejects an unknown time zone', async () => {
    await expect(
      create(ids.host, { ...toCreateEventPayload(input), timezone: 'Mars/Olympus' }),
    ).rejects.toThrow(/Unknown time zone/);
  });

  it('rejects too many slots', async () => {
    await expect(
      create(ids.host, { ...toCreateEventPayload(input), menu: [{ name: 'Mains', slots: 31 }] }),
    ).rejects.toThrow(/0–30 slots/);
  });

  it('needs an account', async () => {
    await expect(create(null, toCreateEventPayload(input))).rejects.toThrow(/permission denied/);
  });
});
