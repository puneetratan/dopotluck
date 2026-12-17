import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;
let otherEventId: string;

const upload = (user: string, name: string) =>
  as(
    db,
    user,
    `insert into storage.objects (bucket_id, name, owner) values ('event-covers', $1, $2)`,
    [name, user],
  );

const newEvent = async (host: string, title: string) => {
  const [row] = await as<{ id: string }>(db, host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'party',
      title,
      starts_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
      timezone: 'UTC',
      menu: [],
    }),
  ]);
  return row!.id;
};

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  eventId = await newEvent(ids.host, 'Birthday');
  otherEventId = await newEvent(ids.guestA, 'Asha’s party');
  await as(
    db,
    ids.host,
    `insert into invites (event_id, user_id, name, channel, invited_by) values ($1, $2, 'Asha', 'app', $3)`,
    [eventId, ids.guestA, ids.host],
  );
});

describe('cover photo files', () => {
  it('the bucket is public, with a size and type limit', async () => {
    const { rows } = await db.query<{ public: boolean; mb: number; types: string[] }>(
      `select public, file_size_limit / 1048576 as mb, allowed_mime_types as types
       from storage.buckets where id = 'event-covers'`,
    );
    expect(rows[0]).toMatchObject({
      public: true,
      types: ['image/jpeg', 'image/png', 'image/webp'],
    });
    expect(Number(rows[0]!.mb)).toBe(5);
  });

  it('hosts upload into their event’s folder; guests and other folders are refused', async () => {
    await upload(ids.host, `${eventId}/a.jpg`);
    await expect(upload(ids.guestA, `${eventId}/b.jpg`)).rejects.toThrow(/row-level security/);
    await expect(upload(ids.host, `${otherEventId}/c.jpg`)).rejects.toThrow(/row-level security/);
    await expect(upload(ids.host, `not-an-event/d.jpg`)).rejects.toThrow(/row-level security/);
    await expect(upload(ids.host, `d.jpg`)).rejects.toThrow(/row-level security/);
  });

  it('only hosts remove them', async () => {
    const gone = await as(
      db,
      ids.guestA,
      `delete from storage.objects where name = $1 returning id`,
      [`${eventId}/a.jpg`],
    );
    expect(gone).toHaveLength(0);
    expect(
      await as(db, ids.host, `delete from storage.objects where name = $1 returning id`, [
        `${eventId}/a.jpg`,
      ]),
    ).toHaveLength(1);
  });
});

describe('events.cover_url', () => {
  it('accepts the event’s own file or an https URL', async () => {
    await as(db, ids.host, `update events set cover_url = $2 where id = $1`, [
      eventId,
      `${eventId}/x.jpg`,
    ]);
    await as(db, ids.host, `update events set cover_url = $2 where id = $1`, [
      eventId,
      'https://example.com/old-cover.jpg',
    ]);
  });

  it('refuses another event’s file, path tricks and plain http', async () => {
    for (const bad of [
      `${otherEventId}/x.jpg`,
      `${eventId}/../${otherEventId}/x.jpg`,
      'http://x.test/a.jpg',
    ]) {
      await expect(
        as(db, ids.host, `update events set cover_url = $2 where id = $1`, [eventId, bad]),
      ).rejects.toThrow(/events_cover_url_check/);
    }
  });

  it('the RSVP website can read it by invite token (service role only)', async () => {
    await as(db, ids.host, `update events set cover_url = $2 where id = $1`, [
      eventId,
      `${eventId}/y.jpg`,
    ]);
    const [t] = await as<{ t: string }>(db, ids.host, `select event_share_token($1) as t`, [
      eventId,
    ]);
    const [c] = await asService<{ c: string }>(db, `select guest_cover($1) as c`, [t!.t]);
    expect(c!.c).toBe(`${eventId}/y.jpg`);
    await expect(as(db, ids.guestA, `select guest_cover($1)`, [t!.t])).rejects.toThrow(
      /permission denied/,
    );
  });
});
