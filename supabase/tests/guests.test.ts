import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;
let shareToken: string;
let personalToken: string;
let slotId: string;

type GuestEvent = {
  event: { title: string; address: string | null; address_hidden: boolean; host_name: string };
  invite: { is_share_link: boolean; name: string | null; rsvp: { status: string } | null };
  menu: { category: string; items: { name: string | null; who: string | null; open: boolean }[] }[];
  going: number;
};

const guestEvent = async (token: string) =>
  (await asService<{ g: GuestEvent | null }>(db, `select guest_event($1) as g`, [token]))[0]!.g;

const notes = async (user: string) =>
  (
    await db.query<{ type: string; data: Record<string, unknown> }>(
      `select type, data from notifications where user_id = $1 order by created_at, id`,
      [user],
    )
  ).rows;

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya Sharma' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  await createUser(db, ids.guestB, { name: 'Ben' });
  await createUser(db, ids.stranger, { name: 'Stranger' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'potluck',
      title: 'Holiday Potluck',
      starts_at: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
      timezone: 'America/New_York',
      location_name: 'Maple Ave area',
      address: '12 Maple Ave',
      theme_id: 'holiday',
      menu: [{ name: 'Mains', slots: 2 }],
    }),
  ]);
  eventId = row!.id;
  shareToken = (
    await as<{ t: string }>(db, ids.host, `select event_share_token($1) as t`, [eventId])
  )[0]!.t;
  await as(
    db,
    ids.host,
    `insert into invites (event_id, name, phone, channel, invited_by) values ($1, 'Dev Mehta', '+919876543210', 'sms', $2)`,
    [eventId, ids.host],
  );
  personalToken = (
    await db.query<{ token: string }>(`select token from invites where name = 'Dev Mehta'`)
  ).rows[0]!.token;
  slotId = (await db.query<{ id: string }>(`select id from menu_items limit 1`)).rows[0]!.id;
});

describe('web guests (guest_event / guest_rsvp)', () => {
  it('only the website server can call them', async () => {
    await expect(as(db, ids.stranger, `select guest_event($1)`, [shareToken])).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(db, null, `select guest_event($1)`, [shareToken])).rejects.toThrow(
      /permission denied/,
    );
  });

  it('shows the event but hides the address until RSVP yes', async () => {
    const g = await guestEvent(shareToken);
    expect(g!.event.title).toBe('Holiday Potluck');
    expect(g!.event.host_name).toBe('Priya Sharma');
    expect(g!.event.address).toBeNull();
    expect(g!.event.address_hidden).toBe(true);
    expect(g!.invite.is_share_link).toBe(true);
    expect(g!.menu[0]!.items.every((i) => i.open)).toBe(true);
  });

  it('returns nothing for unknown links', async () => {
    expect(await guestEvent('0'.repeat(32))).toBeNull();
  });

  it('a share-link RSVP needs a name and creates the guest their own invite', async () => {
    await expect(asService(db, `select guest_rsvp($1, null, 'yes')`, [shareToken])).rejects.toThrow(
      /your name/,
    );
    const [r] = await asService<{ r: { token: string } }>(
      db,
      `select guest_rsvp($1, 'Nina Shah', 'yes', 2, 1, 'No nuts please') as r`,
      [shareToken],
    );
    const mine = r!.r.token;
    expect(mine).not.toBe(shareToken);
    const g = await guestEvent(mine);
    expect(g!.invite.name).toBe('Nina Shah');
    expect(g!.invite.rsvp!.status).toBe('yes');
    expect(g!.event.address).toBe('12 Maple Ave');
    expect(g!.going).toBe(3);
  });

  it('a personal link updates that invite, and the host hears about it', async () => {
    await asService(db, `select guest_rsvp($1, 'Dev', 'no')`, [personalToken]);
    const g = await guestEvent(personalToken);
    expect(g!.invite.rsvp!.status).toBe('no');
    const hostNotes = await notes(ids.host);
    expect(hostNotes.map((n) => n.type)).toEqual(expect.arrayContaining(['rsvp_yes', 'rsvp_no']));
    expect(hostNotes.find((n) => n.type === 'rsvp_yes')!.data).toMatchObject({
      name: 'Nina Shah',
      via: 'web',
    });
  });
});

describe('accept_invite (app users opening a link)', () => {
  it('a share link adds the person to the event', async () => {
    const [r] = await as<{ id: string }>(db, ids.guestA, `select accept_invite($1) as id`, [
      shareToken,
    ]);
    expect(r!.id).toBe(eventId);
    expect(await as(db, ids.guestA, `select id from events where id = $1`, [eventId])).toHaveLength(
      1,
    );
  });

  it('opening it again is harmless', async () => {
    await as(db, ids.guestA, `select accept_invite($1)`, [shareToken]);
    const { rows } = await db.query<{ n: number }>(
      `select count(*)::int as n from invites where user_id = $1`,
      [ids.guestA],
    );
    expect(rows[0]!.n).toBe(1);
  });

  it('rejects unknown links', async () => {
    await expect(as(db, ids.guestB, `select accept_invite($1)`, ['nope'])).rejects.toThrow(
      /not valid/,
    );
  });
});

describe('notifications', () => {
  it('a dish claim tells the host', async () => {
    await as(db, ids.guestA, `select claim_slot($1, 'Samosas')`, [slotId]);
    const n = (await notes(ids.host)).find((x) => x.type === 'dish_claimed');
    expect(n!.data).toMatchObject({ name: 'Asha', dish: 'Samosas', category: 'Mains' });
  });

  it('inviting an app user tells them', async () => {
    await as(
      db,
      ids.host,
      `insert into invites (event_id, user_id, name, channel, invited_by) values ($1, $2, 'Ben', 'app', $3)`,
      [eventId, ids.guestB, ids.host],
    );
    expect((await notes(ids.guestB)).map((n) => n.type)).toContain('invited');
  });

  it('host updates reach guests with the app, not the host', async () => {
    await as(
      db,
      ids.host,
      `insert into event_posts (event_id, author_id, body) values ($1, $2, 'Parking on the street')`,
      [eventId, ids.host],
    );
    expect((await notes(ids.guestA)).map((n) => n.type)).toContain('post');
    expect((await notes(ids.host)).map((n) => n.type)).not.toContain('post');
  });

  it('a time change tells guests what changed', async () => {
    await as(
      db,
      ids.host,
      `update events set starts_at = starts_at + interval '30 minutes' where id = $1`,
      [eventId],
    );
    const n = (await notes(ids.guestA)).find((x) => x.type === 'event_updated');
    expect(n!.data).toMatchObject({ changes: ['time'] });
  });

  it('people only read and mark their own', async () => {
    const theirs = await as(db, ids.guestA, `select id from notifications where user_id = $1`, [
      ids.host,
    ]);
    expect(theirs).toHaveLength(0);
    const marked = await as(
      db,
      ids.guestA,
      `update notifications set read_at = now() returning id`,
    );
    expect(marked.length).toBe((await notes(ids.guestA)).length);
  });

  it('nobody can write notifications through the API', async () => {
    await expect(
      as(db, ids.guestA, `insert into notifications (user_id, type) values ($1, 'nudge')`, [
        ids.host,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('nudges and reminders', () => {
  it('nudges guests who are going but bringing nothing', async () => {
    await as(
      db,
      ids.guestB,
      `insert into rsvps (invite_id, status) select id, 'yes' from invites where user_id = $1`,
      [ids.guestB],
    );
    const [r] = await as<{ n: number }>(
      db,
      ids.host,
      `select nudge_guests($1, 'going_no_dish', 'Grab a slot!') as n`,
      [eventId],
    );
    expect(r!.n).toBe(1); // Ben; Asha is bringing samosas
    expect((await notes(ids.guestB)).map((n) => n.type)).toContain('nudge');
  });

  it('only hosts can nudge', async () => {
    await expect(
      as(db, ids.guestA, `select nudge_guests($1, 'all', 'hi')`, [eventId]),
    ).rejects.toThrow(/Only hosts/);
  });

  it('queues one reminder per person the day before, once', async () => {
    const [first] = (await db.query<{ n: number }>(`select queue_reminders() as n`)).rows;
    expect(first!.n).toBe(2); // Ben (going) and the host
    const [again] = (await db.query<{ n: number }>(`select queue_reminders() as n`)).rows;
    expect(again!.n).toBe(0);
  });
});

describe('cancel and delete', () => {
  it('cancelling tells guests', async () => {
    await as(db, ids.host, `update events set status = 'cancelled' where id = $1`, [eventId]);
    expect((await notes(ids.guestB)).map((n) => n.type)).toContain('event_cancelled');
  });

  it('deleting an account removes their events and keeps others’ data as "Former guest"', async () => {
    // Asha hosts her own event and is a guest at the host's.
    await as(db, ids.guestA, `select create_event($1::jsonb)`, [
      JSON.stringify({
        type: 'party',
        title: 'Asha’s 30th',
        starts_at: '2027-05-01T23:00:00Z',
        timezone: 'UTC',
      }),
    ]);
    await as(db, ids.guestA, `select delete_account()`);

    const { rows: users } = await db.query(`select 1 from auth.users where id = $1`, [ids.guestA]);
    expect(users).toHaveLength(0);
    const { rows: events } = await db.query(`select 1 from events where host_id = $1`, [
      ids.guestA,
    ]);
    expect(events).toHaveLength(0);
    const { rows: dishes } = await db.query<{ name: string; who: string }>(
      `select m.name, i.name as who from menu_items m join invites i on i.id = m.claimed_by where m.id = $1`,
      [slotId],
    );
    expect(dishes[0]).toEqual({ name: 'Samosas', who: 'Former guest' });
  });
});
