import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite, type Transaction } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';

const root = join(import.meta.dirname, '..');

/** A fresh database with the Supabase stand-in, every migration and the seed applied. */
export async function freshDb(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { citext } });
  await db.exec(readFileSync(join(root, 'tests/supabase-stub.sql'), 'utf8'));
  const migrations = readdirSync(join(root, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrations) {
    await db.exec(readFileSync(join(root, 'migrations', file), 'utf8'));
  }
  await db.exec(readFileSync(join(root, 'seed.sql'), 'utf8'));
  return db;
}

/**
 * Creates an account the way Supabase Auth does (the profile comes from the trigger).
 * An email counts as verified (as with Google, Apple or an email code) unless `unverified`.
 */
export async function createUser(
  db: PGlite,
  id: string,
  meta: { name?: string; phone?: string; email?: string; unverified?: boolean } = {},
) {
  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, phone, raw_user_meta_data)
     values ($1, $2, $3, $4, $5)`,
    [
      id,
      meta.email ?? null,
      meta.email && !meta.unverified ? new Date().toISOString() : null,
      meta.phone ?? null,
      JSON.stringify({ full_name: meta.name }),
    ],
  );
}

type Role = 'authenticated' | 'anon';

/**
 * Runs SQL as a signed-in user (or anon), like a request through the Supabase API.
 * Each call is its own transaction and is rolled back on error.
 */
export async function as<T = Record<string, unknown>>(
  db: PGlite,
  user: string | null,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx: Transaction) => {
    const role: Role = user ? 'authenticated' : 'anon';
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await tx.exec(`set local role ${role}`);
    const res = await tx.query<T>(sql, params);
    return res.rows;
  });
}

/** Runs SQL as the RSVP website's server (service role, bypasses row-level security). */
export async function asService<T = Record<string, unknown>>(
  db: PGlite,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return db.transaction(async (tx: Transaction) => {
    await tx.exec(`set local role service_role`);
    const res = await tx.query<T>(sql, params);
    return res.rows;
  });
}

export const ids = {
  host: '00000000-0000-4000-8000-000000000001',
  guestA: '00000000-0000-4000-8000-00000000000a',
  guestB: '00000000-0000-4000-8000-00000000000b',
  stranger: '00000000-0000-4000-8000-0000000000ff',
};
