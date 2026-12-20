import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, asService, createUser, freshDb, ids } from './helpers';

let db: PGlite;

const submit = (
  sender: string | null,
  over: Partial<{ name: string; email: string; topic: string; message: string }> = {},
) =>
  asService<{ id: string }>(db, `select submit_contact($1, $2, $3, $4, $5) as id`, [
    over.name ?? 'Asha',
    over.email ?? 'Asha@Example.com ',
    over.topic ?? 'help',
    over.message ?? 'How do I add a co-host to my party?',
    sender,
  ]);

beforeAll(async () => {
  db = await freshDb();
  await createUser(db, ids.host, { name: 'Priya' });
});

describe('contact messages', () => {
  it('the website saves a message, trimmed, with the email lower-cased', async () => {
    const [row] = await submit('sender-1');
    const { rows } = await db.query<{ email: string; topic: string; emailed_at: string | null }>(
      `select email, topic, emailed_at from contact_messages where id = $1`,
      [row!.id],
    );
    expect(rows[0]).toEqual({ email: 'asha@example.com', topic: 'help', emailed_at: null });
  });

  it('refuses bad input', async () => {
    await expect(submit('s', { email: 'not-an-email' })).rejects.toThrow(/check constraint/);
    await expect(submit('s', { topic: 'sales' })).rejects.toThrow(/check constraint/);
    await expect(submit('s', { message: '   hi    ' })).rejects.toThrow(/check constraint/);
    await expect(submit('s', { message: 'x'.repeat(4001) })).rejects.toThrow(/check constraint/);
    await expect(submit('s', { name: '  ' })).rejects.toThrow(/check constraint/);
  });

  it('allows 5 messages an hour from one sender, then refuses', async () => {
    for (let i = 0; i < 5; i++) await submit('busy-sender');
    await expect(submit('busy-sender')).rejects.toThrow(/Too many messages/);
    // Someone else is not affected.
    await expect(submit('another-sender')).resolves.toHaveLength(1);
  });

  it('nobody but the website can send or read them', async () => {
    const call = `select submit_contact('A', 'a@b.co', 'help', 'Hello there, friends', null)`;
    await expect(as(db, null, call)).rejects.toThrow(/permission denied/);
    await expect(as(db, ids.host, call)).rejects.toThrow(/permission denied/);
    await expect(as(db, null, `select * from contact_messages`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(db, ids.host, `select * from contact_messages`)).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe('contact message retention', () => {
  it('deletes messages older than two years, keeps newer ones', async () => {
    await db.query(
      `insert into contact_messages (name, email, topic, message, created_at)
       values ('Old', 'old@example.com', 'other', 'From a long time ago', now() - interval '25 months')`,
    );
    await db.query(`select purge_old_contact_messages()`);
    const { rows } = await db.query<{ old: number; total: number }>(
      `select count(*) filter (where name = 'Old')::int as old, count(*)::int as total
       from contact_messages`,
    );
    expect(rows[0]!.old).toBe(0);
    expect(rows[0]!.total).toBeGreaterThan(0);
  });
});
