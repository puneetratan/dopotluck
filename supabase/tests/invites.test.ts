import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, createUser, freshDb, ids } from './helpers';

let db: PGlite;
let eventId: string;

const shareToken = (user: string) =>
  as<{ t: string }>(db, user, `select event_share_token($1) as t`, [eventId]);

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Host' });
  await createUser(db, ids.guestA, { name: 'Asha' });
  await createUser(db, ids.stranger, { name: 'Stranger' });
  const [row] = await as<{ id: string }>(db, ids.host, `select create_event($1::jsonb) as id`, [
    JSON.stringify({
      type: 'potluck',
      title: 'Share Test',
      starts_at: '2027-03-06T23:00:00Z',
      timezone: 'America/New_York',
    }),
  ]);
  eventId = row!.id;
  await as(
    db,
    ids.host,
    `insert into invites (event_id, user_id, name, channel, invited_by) values ($1, $2, 'Asha', 'app', $3)`,
    [eventId, ids.guestA, ids.host],
  );
});

describe('event share link', () => {
  it('gives the host one stable token per event', async () => {
    const [a] = await shareToken(ids.host);
    const [b] = await shareToken(ids.host);
    expect(a!.t).toMatch(/^[0-9a-f]{32}$/);
    expect(b!.t).toBe(a!.t);
    const { rows } = await db.query<{ n: number }>(
      `select count(*)::int as n from invites where event_id = $1 and channel = 'link'`,
      [eventId],
    );
    expect(rows[0]!.n).toBe(1);
  });

  it('is refused to guests and strangers', async () => {
    await expect(shareToken(ids.guestA)).rejects.toThrow(/Only hosts/);
    await expect(shareToken(ids.stranger)).rejects.toThrow(/Only hosts/);
  });

  it('cannot be duplicated directly', async () => {
    await expect(
      as(
        db,
        ids.host,
        `insert into invites (event_id, channel, invited_by) values ($1, 'link', $2)`,
        [eventId, ids.host],
      ),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe('inviting contacts', () => {
  it('the host can add people by phone or email, without an account', async () => {
    const rows = await as<{ id: string }>(
      db,
      ids.host,
      `insert into invites (event_id, name, phone, email, channel, invited_by)
       values ($1, 'Dev Mehta', '+919876543210', null, 'sms', $2),
              ($1, 'Ben Carter', null, 'ben@example.com', 'email', $2)
       returning id`,
      [eventId, ids.host],
    );
    expect(rows).toHaveLength(2);
  });

  it('a guest cannot see invite tokens or invite others', async () => {
    await expect(as(db, ids.guestA, `select token from invites`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as(
        db,
        ids.guestA,
        `insert into invites (event_id, name, phone, channel, invited_by) values ($1, 'X', '+15550000000', 'sms', $2)`,
        [eventId, ids.guestA],
      ),
    ).rejects.toThrow(/row-level security/);
  });
});
