import type { PGlite } from '@electric-sql/pglite';
import {
  ASSIGNMENT_STATES,
  EVENT_STATUSES,
  EVENT_TYPES,
  INVITE_CHANNELS,
  NOTIFICATION_TYPES,
  PROVIDER_TYPES,
  RSVP_STATUSES,
} from '@dopotluck/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { as, createUser, freshDb, ids } from './helpers';

let db: PGlite;

beforeAll(async () => {
  db = await freshDb();
});

describe('schema', () => {
  it('Postgres enums match packages/shared', async () => {
    const enumValues = async (name: string) =>
      (
        await db.query<{ v: string }>(
          `select e.enumlabel as v from pg_enum e join pg_type t on t.oid = e.enumtypid
           where t.typname = $1 order by e.enumsortorder`,
          [name],
        )
      ).rows.map((r) => r.v);

    expect(await enumValues('event_type')).toEqual([...EVENT_TYPES]);
    expect(await enumValues('event_status')).toEqual([...EVENT_STATUSES]);
    expect(await enumValues('rsvp_status')).toEqual([...RSVP_STATUSES]);
    expect(await enumValues('provider_type')).toEqual([...PROVIDER_TYPES]);
  });

  it('check constraints match packages/shared', async () => {
    const checks = (
      await db.query<{ def: string }>(
        `select pg_get_constraintdef(oid) as def from pg_constraint where contype = 'c'`,
      )
    ).rows.map((r) => r.def);
    const has = (values: readonly string[]) =>
      checks.some((def) => values.every((v) => def.includes(`'${v}'`)));

    expect(has(INVITE_CHANNELS)).toBe(true);
    expect(has(ASSIGNMENT_STATES)).toBe(true);
    expect(has(NOTIFICATION_TYPES)).toBe(true);
  });

  it('seeds 9 themes and 9 templates, all pointing at real themes', async () => {
    const { rows } = await db.query<{ themes: number; templates: number; orphans: number }>(`
      select (select count(*) from themes)::int as themes,
             (select count(*) from templates)::int as templates,
             (select count(*) from templates t left join themes th on th.id = t.theme_id
               where th.id is null)::int as orphans`);
    expect(rows[0]).toEqual({ themes: 9, templates: 9, orphans: 0 });
  });

  it('creates a profile when an account is created', async () => {
    await createUser(db, ids.stranger, { name: 'Sam', phone: '14155550100' });
    const [p] = await as<{ display_name: string; phone: string }>(
      db,
      ids.stranger,
      `select display_name, phone from profiles where id = $1`,
      [ids.stranger],
    );
    expect(p).toEqual({ display_name: 'Sam', phone: '+14155550100' });
  });

  it('invite tokens are 32 hex characters', async () => {
    const { rows } = await db.query<{ t: string }>(
      `select replace(gen_random_uuid()::text, '-', '') as t`,
    );
    expect(rows[0]?.t).toMatch(/^[0-9a-f]{32}$/);
  });
});
