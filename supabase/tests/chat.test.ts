import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;

const say = (user: string, body: string) =>
  as<{ id: string }>(
    db,
    user,
    `insert into event_messages (event_id, body) values ($1, $2) returning id`,
    [eventId, body],
  );

const read = (user: string) =>
  as<{ body: string }>(
    db,
    user,
    `select body from event_messages where event_id = $1 order by created_at, id`,
    [eventId],
  );

const chatNotes = async (user: string) =>
  (
    await db.query<{ data: { count: number; body: string; name: string }; read_at: string | null }>(
      `select data, read_at from notifications where user_id = $1 and type = 'chat'`,
      [user],
    )
  ).rows;

const rsvp = (user: string, status: 'yes' | 'maybe' | 'no') =>
  as(
    db,
    user,
    `insert into rsvps (invite_id, status) select id, $2 from invites where user_id = $1
     on conflict (invite_id) do update set status = excluded.status`,
    [user, status],
  );

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  await createUser(db, ids.guestB, { name: 'Ben' });
  await createUser(db, ids.stranger, { name: 'Stranger' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'party',
      title: 'Game Night',
      starts_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      timezone: 'UTC',
      menu: [],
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
  }
  await rsvp(ids.guestA, 'yes');
});

describe('who is in the chat', () => {
  it('lets the host and guests who are going talk', async () => {
    await say(ids.host, 'Welcome!');
    await say(ids.guestA, 'Can’t wait');
    expect((await read(ids.guestA)).map((m) => m.body)).toEqual(['Welcome!', 'Can’t wait']);
  });

  it('keeps out guests who have not said going or maybe, and strangers', async () => {
    expect(await read(ids.guestB)).toEqual([]);
    await expect(say(ids.guestB, 'hi')).rejects.toThrow(/row-level security/);
    expect(await read(ids.stranger)).toEqual([]);
    await expect(say(ids.stranger, 'hi')).rejects.toThrow(/row-level security/);
  });

  it('lets a guest in once they say maybe, and out again if they say no', async () => {
    await rsvp(ids.guestB, 'maybe');
    expect((await read(ids.guestB)).length).toBe(2);
    await rsvp(ids.guestB, 'no');
    expect(await read(ids.guestB)).toEqual([]);
    await rsvp(ids.guestB, 'maybe');
  });

  it('refuses sending as someone else, and blank messages', async () => {
    await expect(
      as(
        db,
        ids.guestA,
        `insert into event_messages (event_id, sender_id, body) values ($1, $2, 'x')`,
        [eventId, ids.host],
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(say(ids.guestA, '   ')).rejects.toThrow(/check constraint/);
  });

  it('is read-only once the event is cancelled', async () => {
    await db.query(`update events set status = 'cancelled' where id = $1`, [eventId]);
    await expect(say(ids.guestA, 'still on?')).rejects.toThrow(/row-level security/);
    expect((await read(ids.guestA)).length).toBe(2);
    await db.query(`update events set status = 'published' where id = $1`, [eventId]);
  });
});

describe('chat notifications', () => {
  it('collects new messages into one unread notification per person', async () => {
    await db.query(`delete from notifications`);
    await say(ids.host, 'Bring board games');
    await say(ids.host, 'And snacks');
    const notes = await chatNotes(ids.guestA);
    expect(notes).toHaveLength(1);
    expect(notes[0]!.data).toMatchObject({ count: 2, body: 'And snacks', name: 'Priya' });
    // The sender isn't notified about their own messages.
    expect(await chatNotes(ids.host)).toHaveLength(0);
  });

  it('marking the chat read clears the count and starts a new notification next time', async () => {
    const [before] = await as<{ n: number }>(db, ids.guestA, `select chat_unread($1) as n`, [
      eventId,
    ]);
    expect(before!.n).toBeGreaterThan(0);
    await as(db, ids.guestA, `select mark_chat_read($1)`, [eventId]);
    const [after] = await as<{ n: number }>(db, ids.guestA, `select chat_unread($1) as n`, [
      eventId,
    ]);
    expect(after!.n).toBe(0);
    expect((await chatNotes(ids.guestA))[0]!.read_at).not.toBeNull();
    await say(ids.host, 'See you at 7');
    const notes = await chatNotes(ids.guestA);
    expect(notes).toHaveLength(2);
    expect(notes.find((n) => n.read_at === null)!.data.count).toBe(1);
  });

  it('respects muting the chat', async () => {
    await db.query(`delete from notifications`);
    await as(
      db,
      ids.guestB,
      `insert into chat_state (event_id, muted) values ($1, true)
       on conflict (event_id, user_id) do update set muted = true`,
      [eventId],
    );
    await say(ids.host, 'Parking is on the street');
    expect(await chatNotes(ids.guestB)).toHaveLength(0);
    expect(await chatNotes(ids.guestA)).toHaveLength(1);
  });
});

describe('report and block', () => {
  it('reporting keeps a copy for the team, and blocking hides the sender', async () => {
    const [msg] = await say(ids.guestB, 'something rude');
    const [r] = await as<{ id: string }>(
      db,
      ids.guestA,
      `select report_message($1, 'rude', true) as id`,
      [msg!.id],
    );
    const { rows } = await db.query<{ message_body: string; reported_user_id: string }>(
      `select message_body, reported_user_id from reports where id = $1`,
      [r!.id],
    );
    expect(rows[0]).toEqual({ message_body: 'something rude', reported_user_id: ids.guestB });

    // Asha no longer sees Ben's messages or hears about them; others still do.
    expect((await read(ids.guestA)).map((m) => m.body)).not.toContain('something rude');
    expect((await read(ids.host)).map((m) => m.body)).toContain('something rude');
    await db.query(`delete from notifications`);
    await say(ids.guestB, 'another one');
    expect(await chatNotes(ids.guestA)).toHaveLength(0);
    expect(await chatNotes(ids.host)).toHaveLength(1);
  });

  it('reports stay private, and only chat members can report', async () => {
    await expect(as(db, ids.guestA, `select * from reports`)).rejects.toThrow(/permission denied/);
    const [msg] = await say(ids.host, 'hello');
    await expect(as(db, ids.stranger, `select report_message($1, 'x')`, [msg!.id])).rejects.toThrow(
      /Message not found/,
    );
  });

  it('blocks are private to the person who made them, and can be undone', async () => {
    expect(await as(db, ids.guestB, `select * from blocks`)).toEqual([]);
    await as(db, ids.guestA, `delete from blocks where blocked_id = $1`, [ids.guestB]);
    expect((await read(ids.guestA)).map((m) => m.body)).toContain('something rude');
  });

  it('a blocked person’s other notifications stop too (RSVPs to their event)', async () => {
    await as(db, ids.host, `insert into blocks (blocked_id) values ($1)`, [ids.guestB]);
    await db.query(`delete from notifications`);
    await rsvp(ids.guestB, 'yes');
    const { rows } = await db.query(`select 1 from notifications where user_id = $1`, [ids.host]);
    expect(rows).toHaveLength(0);
    await as(db, ids.host, `delete from blocks where blocked_id = $1`, [ids.guestB]);
  });
});

describe('moderation and accounts', () => {
  it('the host can remove any message; guests only their own', async () => {
    const [mine] = await say(ids.guestA, 'oops typo');
    const [theirs] = await say(ids.guestB, 'off-topic');
    const removed = await as(
      db,
      ids.guestA,
      `delete from event_messages where id = $1 returning id`,
      [theirs!.id],
    );
    expect(removed).toHaveLength(0);
    expect(
      await as(db, ids.guestA, `delete from event_messages where id = $1 returning id`, [mine!.id]),
    ).toHaveLength(1);
    expect(
      await as(db, ids.host, `delete from event_messages where id = $1 returning id`, [theirs!.id]),
    ).toHaveLength(1);
  });

  it('deleting an account removes that person’s messages', async () => {
    await say(ids.guestB, 'bye all');
    await as(db, ids.guestB, `select delete_account()`);
    const { rows } = await db.query(`select 1 from event_messages where sender_id = $1`, [
      ids.guestB,
    ]);
    expect(rows).toHaveLength(0);
  });
});
