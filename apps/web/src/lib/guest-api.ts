import 'server-only';

import { coverImageUrl, type RsvpStatus, type ThemeTokens } from '@dopotluck/shared';
import { createClient } from '@supabase/supabase-js';

/**
 * Talks to the database as the website's server. The secret key never reaches
 * the browser (server-only), and these functions only ever touch the one invite
 * behind the token in the URL.
 */
function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example)');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type GuestEvent = {
  event: {
    title: string;
    type: 'potluck' | 'party';
    status: 'published' | 'cancelled';
    description: string | null;
    starts_at: string;
    ends_at: string | null;
    timezone: string;
    location_name: string | null;
    address: string | null;
    address_hidden: boolean;
    party_options: { dress_code?: string; allow_plus_ones?: boolean; gift_note?: string };
    theme: ThemeTokens | null;
    host_name: string | null;
    /** The host's cover photo, if any (public URL). */
    cover_image: string | null;
  };
  invite: {
    is_share_link: boolean;
    name: string | null;
    rsvp: { status: RsvpStatus; adults: number; kids: number; dietary_note: string | null } | null;
  };
  menu: { category: string; items: { name: string | null; who: string | null; open: boolean }[] }[];
  going: number;
};

export async function getGuestEvent(token: string): Promise<GuestEvent | null> {
  const client = db();
  const [event, cover] = await Promise.all([
    client.rpc('guest_event', { p_token: token }),
    client.rpc('guest_cover', { p_token: token }),
  ]);
  if (event.error) throw new Error(event.error.message);
  const g = (event.data as GuestEvent | null) ?? null;
  if (!g) return null;
  // A missing cover never breaks the invite page.
  g.event.cover_image = cover.error
    ? null
    : coverImageUrl(process.env.SUPABASE_URL!, cover.data as string | null);
  return g;
}

export async function sendGuestRsvp(input: {
  token: string;
  name?: string;
  status: RsvpStatus;
  adults: number;
  kids: number;
  dietaryNote?: string;
  plusOneNames?: string[];
  email?: string;
}): Promise<{ token: string }> {
  const { data, error } = await db().rpc('guest_rsvp', {
    p_token: input.token,
    p_name: input.name ?? null,
    p_status: input.status,
    p_adults: input.adults,
    p_kids: input.kids,
    p_dietary_note: input.dietaryNote ?? null,
    p_plus_one_names: input.plusOneNames ?? [],
    p_email: input.email ?? null,
  });
  if (error) throw new Error(error.message);
  return data as { token: string };
}

export type GuestAccount = { email: string | null; in_app: boolean };

/** A personal invite's email (to fill in the form) and whether it is in someone's app. */
export async function getGuestAccount(token: string): Promise<GuestAccount | null> {
  const { data, error } = await db().rpc('guest_account', { p_token: token });
  if (error) return null; // never breaks the invite page
  return (data as GuestAccount | null) ?? null;
}
