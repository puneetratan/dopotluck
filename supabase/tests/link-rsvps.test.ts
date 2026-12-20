import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;
let shareToken: string;

const webRsvp = async (token: string, name: string, status: string, email: string | null) =>
  (
    await asService<{ r: { token: string } }>(
      db,
      `select guest_rsvp($1, $2, $3::rsvp_status, 1, 0, null, null, '{}', $4) as r`,
      [token, name, status, email],
    )
  )[0]!.r.token;

const guests = async () =>
  (
    await db.query<{ name: string; user_id: string | null; email: string | null; status: string }>(
      `select i.name, i.user_id, i.email::text as email, r.status::text as status
       from invites i left join rsvps r on r.invite_id = i.id
       where i.event_id = $1 and i.channel <> 'link' and i.removed_at is null order by i.name`,
      [eventId],
    )
  ).rows;

const link = async (user: string) =>
  (await as<{ n: number }>(db, user, `select link_my_invites() as n`))[0]!.n;

const hostNotes = async () =>
  (
    await db.query<{ type: string }>(`select type from notifications where user_id = $1`, [
      ids.host,
    ])
  ).rows.map((r) => r.type);

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya Sharma', email: 'priya@example.com' });
  await createUser(db, ids.guestA, { name: 'Archana Singh', email: 'archana@example.com' });
  await createUser(db, ids.guestB, { name: 'Ben', email: 'ben@example.com', unverified: true });
  await createUser(db, ids.stranger, { name: 'Sam' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'potluck',
      title: 'Diwali Potluck',
      starts_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      timezone: 'America/New_York',
      menu: [{ name: 'Mains', slots: 2 }],
    }),
  ]);
  eventId = row!.id;
  shareToken = (
    await as<{ t: string }>(db, ids.host, `select event_share_token($1) as t`, [eventId])
  )[0]!.t;
});

describe('web RSVPs with an email', () => {
  it('saves the email, lower-cased, and refuses a broken one', async () => {
    await webRsvp(shareToken, 'Archana Singh', 'yes', '  Archana@Example.com ');
    expect(await guests()).toEqual([
      { name: 'Archana Singh', user_id: null, email: 'archana@example.com', status: 'yes' },
    ]);
    await expect(webRsvp(shareToken, 'X', 'yes', 'not-an-email')).rejects.toThrow(
      /check your email/,
    );
  });

  it('the website can read the email back for the form; nobody else can', async () => {
    const personal = (
      await db.query<{ token: string }>(`select token from invites where name = 'Archana Singh'`)
    ).rows[0]!.token;
    const [g] = await asService<{ a: unknown }>(db, `select guest_account($1) as a`, [personal]);
    expect(g!.a).toEqual({ email: 'archana@example.com', in_app: false });
    const [share] = await asService<{ a: unknown }>(db, `select guest_account($1) as a`, [
      shareToken,
    ]);
    expect(share!.a).toBeNull();
    await expect(as(db, ids.stranger, `select guest_account($1)`, [personal])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('link_my_invites', () => {
  it('signing in with the same verified email puts the RSVP in their app', async () => {
    expect(await link(ids.guestA)).toBe(1);
    expect(await guests()).toEqual([
      { name: 'Archana Singh', user_id: ids.guestA, email: 'archana@example.com', status: 'yes' },
    ]);
    // They can now see the event and its guest list like any app guest.
    const seen = await as<{ id: string }>(db, ids.guestA, `select id from events`);
    expect(seen.map((e) => e.id)).toContain(eventId);
    // Running it again does nothing.
    expect(await link(ids.guestA)).toBe(0);
  });

  it('an unverified email links nothing', async () => {
    await webRsvp(shareToken, 'Ben', 'maybe', 'ben@example.com');
    expect(await link(ids.guestB)).toBe(0);
    expect((await guests()).find((g) => g.name === 'Ben')?.user_id).toBeNull();
  });

  it('needs a signed-in user', async () => {
    await expect(as(db, null, `select link_my_invites()`)).rejects.toThrow(/permission denied/);
  });

  it('a second web RSVP with the same email merges into their guest, newest answer wins', async () => {
    const before = (await hostNotes()).length;
    // Answering again from another browser makes a second web guest...
    await webRsvp(shareToken, 'Archana S', 'no', 'archana@example.com');
    expect((await guests()).filter((g) => g.email === 'archana@example.com')).toHaveLength(2);
    // ...which becomes one again on her next app open.
    expect(await link(ids.guestA)).toBe(1);
    const mine = (await guests()).filter((g) => g.email === 'archana@example.com');
    expect(mine).toEqual([
      { name: 'Archana Singh', user_id: ids.guestA, email: 'archana@example.com', status: 'no' },
    ]);
    // The host heard about the web answer once, not again for the merge.
    expect((await hostNotes()).length).toBe(before + 1);
  });

  it('moves claimed dishes with the guest', async () => {
    const personal = (
      await db.query<{ token: string }>(
        `select token from invites where event_id = $1 and name = 'Dish Person'`,
        [eventId],
      )
    ).rows[0]?.token;
    expect(personal).toBeUndefined();
    await createUser(db, '00000000-0000-4000-8000-0000000000d1', {
      name: 'Dish Person',
      email: 'dish@example.com',
    });
    const token = await webRsvp(shareToken, 'Dish Person', 'yes', 'dish@example.com');
    const webGuest = (
      await db.query<{ id: string }>(`select id from invites where token = $1`, [token])
    ).rows[0]!.id;
    // Also already in the app through the group link.
    await as(db, '00000000-0000-4000-8000-0000000000d1', `select accept_invite($1)`, [shareToken]);
    const slot = (await db.query<{ id: string }>(`select id from menu_items limit 1`)).rows[0]!.id;
    await db.query(`update menu_items set claimed_by = $1, name = 'Samosas' where id = $2`, [
      webGuest,
      slot,
    ]);
    expect(await link('00000000-0000-4000-8000-0000000000d1')).toBe(1);
    const { rows } = await db.query<{ user_id: string }>(
      `select i.user_id from menu_items m join invites i on i.id = m.claimed_by where m.id = $1`,
      [slot],
    );
    expect(rows[0]!.user_id).toBe('00000000-0000-4000-8000-0000000000d1');
    expect((await guests()).filter((g) => g.name === 'Dish Person')).toHaveLength(1);
  });

  it('never links to the host of the event', async () => {
    await webRsvp(shareToken, 'Priya', 'yes', 'priya@example.com');
    expect(await link(ids.host)).toBe(0);
  });
});

describe('accept_invite with a personal web link', () => {
  it('claims it when they are not on the list yet', async () => {
    const token = await webRsvp(shareToken, 'Sam', 'yes', null);
    await as(db, ids.stranger, `select accept_invite($1)`, [token]);
    expect((await guests()).filter((g) => g.name === 'Sam')).toEqual([
      { name: 'Sam', user_id: ids.stranger, email: null, status: 'yes' },
    ]);
  });

  it('merges it when they already joined through the app', async () => {
    const token = await webRsvp(shareToken, 'Sam again', 'maybe', null);
    expect((await guests()).filter((g) => g.name.startsWith('Sam'))).toHaveLength(2);
    await as(db, ids.stranger, `select accept_invite($1)`, [token]);
    expect((await guests()).filter((g) => g.name.startsWith('Sam'))).toEqual([
      { name: 'Sam', user_id: ids.stranger, email: null, status: 'maybe' },
    ]);
  });
});
