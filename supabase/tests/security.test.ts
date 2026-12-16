import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, createUser, freshDb, ids } from './helpers';

/**
 * Row-level security and column rules, checked from each person's point of view.
 * Mirrors "Access rules" in docs/DATA-MODEL.md.
 */
let db: PGlite;
let eventId: string;
let inviteA: string;
let inviteB: string;
let slotId: string;

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Host' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  await createUser(db, ids.guestB, { name: 'Ben' });
  await createUser(db, ids.stranger, { name: 'Stranger' });

  // The host creates a draft event through the API (INSERT … RETURNING must work).
  const [event] = await as<{ id: string }>(
    db,
    ids.host,
    `insert into events (host_id, type, title, starts_at, timezone, address, location_name, template_id, theme_id)
     values ($1, 'potluck', 'Diwali Potluck', '2027-11-07T23:00:00Z', 'America/New_York',
             '12 Maple Ave', 'Maple Ave area', 'diwali-potluck', 'lights')
     returning id`,
    [ids.host],
  );
  eventId = event!.id;

  const [cat] = await as<{ id: string }>(
    db,
    ids.host,
    `insert into menu_categories (event_id, name, slot_count) values ($1, 'Mains', 2) returning id`,
    [eventId],
  );
  const [slot] = await as<{ id: string }>(
    db,
    ids.host,
    `insert into menu_items (event_id, category_id, created_by) values ($1, $2, $3) returning id`,
    [eventId, cat!.id, ids.host],
  );
  slotId = slot!.id;

  const invites = await as<{ id: string; user_id: string }>(
    db,
    ids.host,
    `insert into invites (event_id, user_id, name, channel, invited_by)
     values ($1, $2, 'Asha', 'app', $4), ($1, $3, 'Ben', 'app', $4)
     returning id, user_id`,
    [eventId, ids.guestA, ids.guestB, ids.host],
  );
  inviteA = invites.find((i) => i.user_id === ids.guestA)!.id;
  inviteB = invites.find((i) => i.user_id === ids.guestB)!.id;
});

describe('events', () => {
  it('invited guests cannot see a draft', async () => {
    expect(await as(db, ids.guestA, `select id from events where id = $1`, [eventId])).toHaveLength(
      0,
    );
  });

  it('invited guests see it once published; strangers never do', async () => {
    await as(db, ids.host, `update events set status = 'published' where id = $1`, [eventId]);
    expect(await as(db, ids.guestA, `select id from events where id = $1`, [eventId])).toHaveLength(
      1,
    );
    expect(
      await as(db, ids.stranger, `select id from events where id = $1`, [eventId]),
    ).toHaveLength(0);
  });

  it('nobody without an account can read events', async () => {
    await expect(as(db, null, `select id from events`)).rejects.toThrow(/permission denied/);
  });

  it('guests cannot edit the event', async () => {
    const rows = await as(
      db,
      ids.guestA,
      `update events set title = 'Mine now' where id = $1 returning id`,
      [eventId],
    );
    expect(rows).toHaveLength(0);
  });

  it('the host cannot be changed through the API', async () => {
    await expect(
      as(db, ids.host, `update events set host_id = $2 where id = $1`, [eventId, ids.guestA]),
    ).rejects.toThrow(/cannot be changed/);
  });
});

describe('address masking', () => {
  it('the address column is never readable directly', async () => {
    await expect(
      as(db, ids.host, `select address from events where id = $1`, [eventId]),
    ).rejects.toThrow(/permission denied/);
  });

  it('the host gets the address; a guest only after RSVP "yes"', async () => {
    const addr = (user: string) =>
      as<{ address: string }>(db, user, `select address from event_address($1)`, [eventId]);

    expect(await addr(ids.host)).toEqual([{ address: '12 Maple Ave' }]);
    expect(await addr(ids.guestA)).toEqual([]);

    await as(
      db,
      ids.guestA,
      `insert into rsvps (invite_id, status, via) values ($1, 'maybe', 'app')`,
      [inviteA],
    );
    expect(await addr(ids.guestA)).toEqual([]);

    await as(db, ids.guestA, `update rsvps set status = 'yes' where invite_id = $1`, [inviteA]);
    expect(await addr(ids.guestA)).toEqual([{ address: '12 Maple Ave' }]);
    expect(await addr(ids.stranger)).toEqual([]);
  });
});

describe('invites and RSVPs', () => {
  it('tokens are hidden from everyone; the host reads them via invite_token()', async () => {
    await expect(as(db, ids.guestA, `select token from invites`)).rejects.toThrow(
      /permission denied/,
    );
    const [host] = await as<{ t: string }>(db, ids.host, `select invite_token($1) as t`, [inviteB]);
    expect(host!.t).toMatch(/^[0-9a-f]{32}$/);
    const [guest] = await as<{ t: string | null }>(db, ids.guestA, `select invite_token($1) as t`, [
      inviteB,
    ]);
    expect(guest!.t).toBeNull();
  });

  it('a guest cannot answer for someone else', async () => {
    await expect(
      as(db, ids.guestA, `insert into rsvps (invite_id, status) values ($1, 'no')`, [inviteB]),
    ).rejects.toThrow(/row-level security/);
  });

  it('guests cannot invite people', async () => {
    await expect(
      as(db, ids.guestA, `insert into invites (event_id, name, invited_by) values ($1, 'X', $2)`, [
        eventId,
        ids.guestA,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('claiming a dish', () => {
  it('exactly one guest wins an open slot', async () => {
    const [won] = await as<{ claimed_by: string; name: string }>(
      db,
      ids.guestA,
      `select claimed_by, name from claim_slot($1, 'Samosas')`,
      [slotId],
    );
    expect(won).toEqual({ claimed_by: inviteA, name: 'Samosas' });

    await expect(as(db, ids.guestB, `select claim_slot($1)`, [slotId])).rejects.toThrow(
      /already took this dish/,
    );
  });

  it('a guest cannot claim a dish the host is bringing', async () => {
    const [hostDish] = await as<{ id: string }>(
      db,
      ids.host,
      `insert into menu_items (event_id, name, provider, created_by) values ($1, 'Biryani', 'host', $2) returning id`,
      [eventId, ids.host],
    );
    await expect(as(db, ids.guestB, `select claim_slot($1)`, [hostDish!.id])).rejects.toThrow(
      /already took this dish/,
    );
    // …and so cannot edit it either.
    const edited = await as(
      db,
      ids.guestB,
      `update menu_items set name = 'Hacked' where id = $1 returning id`,
      [hostDish!.id],
    );
    expect(edited).toHaveLength(0);
  });

  it('strangers cannot claim', async () => {
    await expect(as(db, ids.stranger, `select claim_slot($1)`, [slotId])).rejects.toThrow(
      /not invited/,
    );
  });

  it('a guest cannot hand a dish to someone else directly', async () => {
    await expect(
      as(db, ids.guestA, `update menu_items set claimed_by = $2 where id = $1`, [slotId, inviteB]),
    ).rejects.toThrow(/claim_slot/);
  });

  it('a guest can give their dish up', async () => {
    const rows = await as(
      db,
      ids.guestA,
      `update menu_items set claimed_by = null where id = $1 returning id`,
      [slotId],
    );
    expect(rows).toHaveLength(1);
  });

  it('a guest cannot add host-only fields', async () => {
    await expect(
      as(
        db,
        ids.guestB,
        `insert into menu_items (event_id, name, provider, created_by) values ($1, 'Cake', 'host', $2)`,
        [eventId, ids.guestB],
      ),
    ).rejects.toThrow(/Only the host/);
  });

  it('a guest can add their own dish when the host allows it', async () => {
    const rows = await as(
      db,
      ids.guestB,
      `insert into menu_items (event_id, name, created_by, claimed_by) values ($1, 'Kheer', $2, $3) returning id`,
      [eventId, ids.guestB, inviteB],
    );
    expect(rows).toHaveLength(1);
  });
});

describe('profiles', () => {
  it('people at the same event see each other’s name, not phone or email', async () => {
    const cards = await as<{ display_name: string }>(
      db,
      ids.guestA,
      `select display_name from profile_cards order by display_name`,
    );
    expect(cards.map((c) => c.display_name)).toEqual(['Asha', 'Ben', 'Host']);
    expect(
      await as(db, ids.guestA, `select phone from profiles where id = $1`, [ids.guestB]),
    ).toHaveLength(0);
  });

  it('strangers see only themselves', async () => {
    const cards = await as<{ display_name: string }>(
      db,
      ids.stranger,
      `select display_name from profile_cards`,
    );
    expect(cards.map((c) => c.display_name)).toEqual(['Stranger']);
  });
});

describe('public data', () => {
  it('anyone can read active templates and themes', async () => {
    expect(await as(db, null, `select id from templates`)).toHaveLength(9);
    expect(await as(db, null, `select id from themes`)).toHaveLength(9);
  });
});
