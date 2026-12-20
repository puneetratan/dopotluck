import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;
let inviteA: string;
let slots: string[];

const notes = async (user: string) =>
  (
    await db.query<{ type: string; data: Record<string, unknown> }>(
      `select type, data from notifications where user_id = $1 order by created_at, id`,
      [user],
    )
  ).rows;

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya' });
  await createUser(db, ids.guestA, { name: 'Ravi' });
  await createUser(db, ids.stranger, { name: 'Stranger' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'potluck',
      title: 'Diwali Potluck',
      starts_at: '2027-11-06T23:00:00Z',
      timezone: 'America/New_York',
      menu: [{ name: 'Snacks', slots: 3 }],
    }),
  ]);
  eventId = row!.id;
  const [inv] = await as<{ id: string }>(
    db,
    ids.host,
    `insert into invites (event_id, user_id, name, channel, invited_by) values ($1, $2, 'Ravi', 'app', $3) returning id`,
    [eventId, ids.guestA, ids.host],
  );
  inviteA = inv!.id;
  slots = (
    await db.query<{ id: string }>(
      `select id from menu_items where event_id = $1 order by created_at, id`,
      [eventId],
    )
  ).rows.map((r) => r.id);
});

describe('host assigns a dish', () => {
  it('only hosts can assign, and only to invited guests', async () => {
    await expect(
      as(db, ids.guestA, `select assign_slot($1, $2, 'Samosas')`, [slots[0], inviteA]),
    ).rejects.toThrow(/Only hosts/);
    await expect(
      as(db, ids.host, `select assign_slot($1, $2)`, [
        slots[0],
        '00000000-0000-4000-8000-000000000999',
      ]),
    ).rejects.toThrow(/not invited/);
  });

  it('puts the guest down as pending and tells them, not the host', async () => {
    await as(db, ids.host, `select assign_slot($1, $2, 'Samosas')`, [slots[0], inviteA]);
    const { rows } = await db.query<{ name: string; assignment_state: string }>(
      `select name, assignment_state from menu_items where id = $1`,
      [slots[0]],
    );
    expect(rows[0]).toEqual({ name: 'Samosas', assignment_state: 'pending' });
    expect((await notes(ids.guestA)).map((n) => n.type)).toContain('dish_assigned');
    expect((await notes(ids.host)).map((n) => n.type)).not.toContain('dish_claimed');
  });

  it('accepting keeps the dish and tells the host', async () => {
    await as(db, ids.guestA, `select respond_assignment($1, true)`, [slots[0]]);
    const n = (await notes(ids.host)).find((x) => x.type === 'dish_claimed');
    expect(n!.data).toMatchObject({ name: 'Ravi', dish: 'Samosas', accepted: true });
  });

  it('declining opens the slot again and tells the host', async () => {
    await as(db, ids.host, `select assign_slot($1, $2, 'Chai')`, [slots[1], inviteA]);
    await as(db, ids.guestA, `select respond_assignment($1, false)`, [slots[1]]);
    const { rows } = await db.query<{ name: string | null; claimed_by: string | null }>(
      `select name, claimed_by from menu_items where id = $1`,
      [slots[1]],
    );
    expect(rows[0]).toEqual({ name: null, claimed_by: null });
    expect((await notes(ids.host)).some((n) => n.type === 'dish_assigned' && n.data.declined)).toBe(
      true,
    );
  });

  it('nobody else can answer for the guest', async () => {
    await as(db, ids.host, `select assign_slot($1, $2, 'Jalebi')`, [slots[2], inviteA]);
    await expect(
      as(db, ids.stranger, `select respond_assignment($1, true)`, [slots[2]]),
    ).rejects.toThrow(/Nothing to answer/);
  });
});

describe('reset share link', () => {
  it('gives a new link and the old one stops working', async () => {
    const [old] = await as<{ t: string }>(db, ids.host, `select event_share_token($1) as t`, [
      eventId,
    ]);
    const [fresh] = await as<{ t: string }>(db, ids.host, `select reset_share_link($1) as t`, [
      eventId,
    ]);
    expect(fresh!.t).not.toBe(old!.t);
    const [gone] = await asService<{ g: unknown }>(db, `select guest_event($1) as g`, [old!.t]);
    expect(gone!.g).toBeNull();
    const [works] = await asService<{ g: unknown }>(db, `select guest_event($1) as g`, [fresh!.t]);
    expect(works!.g).not.toBeNull();
  });

  it('is for hosts only', async () => {
    await expect(as(db, ids.guestA, `select reset_share_link($1)`, [eventId])).rejects.toThrow(
      /Only hosts/,
    );
  });
});
