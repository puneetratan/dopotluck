import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;

const nudges = async (user: string) =>
  (
    await db.query<{ data: { body: string; auto: boolean } }>(
      `select data from notifications where user_id = $1 and type = 'nudge'`,
      [user],
    )
  ).rows;

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Host' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  await createUser(db, ids.guestB, { name: 'Ben' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'potluck',
      title: 'Brunch',
      starts_at: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      timezone: 'UTC',
      menu: [
        { name: 'Savory', slots: 2 },
        { name: 'Drinks', slots: 1 },
      ],
    }),
  ]);
  eventId = row!.id;
  for (const [user, name] of [
    [ids.guestA, 'Asha'],
    [ids.guestB, 'Ben'],
  ] as const) {
    await as(
      db,
      ids.host,
      `insert into invites (event_id, user_id, name, channel, invited_by) values ($1, $2, $3, 'app', $4)`,
      [eventId, user, name, ids.host],
    );
    await as(
      db,
      user,
      `insert into rsvps (invite_id, status) select id, 'yes' from invites where user_id = $1`,
      [user],
    );
  }
  // Asha is already bringing something savory. (Pick by category: every slot is created in
  // the same instant, so ordering by created_at picks one at random.)
  const slot = (
    await db.query<{ id: string }>(
      `select i.id from menu_items i join menu_categories c on c.id = i.category_id
       where c.name = 'Savory' limit 1`,
    )
  ).rows[0]!;
  await as(db, ids.guestA, `select claim_slot($1, 'Quiche')`, [slot.id]);
});

describe('automatic nudge 3 days before', () => {
  it('nudges only guests who are going and bringing nothing, once', async () => {
    const [first] = (await db.query<{ n: number }>(`select queue_auto_nudges() as n`)).rows;
    expect(first!.n).toBe(1);
    const [ben] = await nudges(ids.guestB);
    expect(ben!.data).toMatchObject({
      auto: true,
      body: 'Still open: 1 savory, 1 drinks. Can you grab one?',
    });
    expect(await nudges(ids.guestA)).toHaveLength(0);
    const [again] = (await db.query<{ n: number }>(`select queue_auto_nudges() as n`)).rows;
    expect(again!.n).toBe(0);
  });

  it('respects the host switching it off', async () => {
    await db.query(
      `update events set auto_nudged_at = null, party_options = '{"auto_nudge": false}' where id = $1`,
      [eventId],
    );
    const [r] = (await db.query<{ n: number }>(`select queue_auto_nudges() as n`)).rows;
    expect(r!.n).toBe(0);
  });
});

describe('web RSVP with +1 names', () => {
  it('stores the names, cleaned up', async () => {
    const [t] = await as<{ t: string }>(db, ids.host, `select event_share_token($1) as t`, [
      eventId,
    ]);
    const [r] = await asService<{ r: { token: string } }>(
      db,
      `select guest_rsvp($1, 'Nina', 'yes', 3, 0, null, null, array['Sam', '  ', ' Lee ']) as r`,
      [t!.t],
    );
    const { rows } = await db.query<{ plus_one_names: string[] }>(
      `select r.plus_one_names from rsvps r join invites i on i.id = r.invite_id where i.token = $1`,
      [r!.r.token],
    );
    expect(rows[0]!.plus_one_names).toEqual(['Sam', 'Lee']);
  });
});
