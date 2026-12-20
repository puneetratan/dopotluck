import { randomUUID } from 'node:crypto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = () => process.env.E2E_SUPABASE_URL!;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** The local stack as the server (bypasses row-level security): for setup and checks. */
export const admin = (): SupabaseClient =>
  createClient(url(), process.env.E2E_SUPABASE_SECRET_KEY!, noSession);

export type TestEvent = {
  hostId: string;
  hostName: string;
  eventId: string;
  title: string;
  /** The event's group link token: /e/<shareToken>. */
  shareToken: string;
  cleanup: () => Promise<void>;
};

/**
 * A host account with one published potluck and its group link, made the way the app does
 * it (create_event and event_share_token, as the signed-in host).
 */
export async function createEvent(
  over: Partial<{ title: string; type: 'potluck' | 'party'; address: string }> = {},
): Promise<TestEvent> {
  const id = randomUUID().slice(0, 8);
  const email = `host-${id}@e2e.test`;
  const password = `pw-${randomUUID()}`;
  const hostName = `Host ${id}`;
  const title = over.title ?? `E2E Potluck ${id}`;

  const db = admin();
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: hostName },
  });
  if (created.error) throw created.error;
  const hostId = created.data.user.id;

  const host = createClient(url(), process.env.E2E_SUPABASE_PUBLISHABLE_KEY!, noSession);
  const signIn = await host.auth.signInWithPassword({ email, password });
  if (signIn.error) throw signIn.error;

  const ev = await host.rpc('create_event', {
    p_event: {
      type: over.type ?? 'potluck',
      title,
      starts_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      timezone: 'America/New_York',
      location_name: 'Maple Ave area',
      address: over.address ?? '12 Maple Ave',
      theme_id: 'holiday',
      menu: [{ name: 'Mains', slots: 2 }],
    },
  });
  if (ev.error) throw ev.error;
  const eventId = ev.data as string;

  const link = await host.rpc('event_share_token', { p_event_id: eventId });
  if (link.error) throw link.error;

  return {
    hostId,
    hostName,
    eventId,
    title,
    shareToken: link.data as string,
    cleanup: async () => {
      await db.from('events').delete().eq('id', eventId);
      await db.auth.admin.deleteUser(hostId);
    },
  };
}

/** A fresh guest name per test, so parallel runs don't see each other. */
export const guestName = () => `Guest ${randomUUID().slice(0, 6)}`;
