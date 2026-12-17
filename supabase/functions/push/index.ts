// Sends push notifications for new rows in public.notifications (Expo Push).
// Called every minute by pg_cron (see docs/SETUP.md), or by hand:
//   curl -X POST $SUPABASE_URL/functions/v1/push -H "Authorization: Bearer $SERVICE_ROLE_KEY"
// Respects each person's switches in profiles.notify_prefs and removes dead tokens.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Row = {
  id: string;
  user_id: string;
  type: string;
  event_id: string | null;
  data: Record<string, unknown>;
};

const PREF: Record<string, string> = {
  rsvp_yes: 'rsvps',
  rsvp_maybe: 'rsvps',
  rsvp_no: 'rsvps',
  dish_claimed: 'dishes',
  dish_assigned: 'dishes',
  invited: 'updates',
  event_updated: 'updates',
  event_cancelled: 'updates',
  post: 'updates',
  reminder: 'reminders',
  nudge: 'nudges',
  chat: 'chat',
};

const s = (v: unknown) => (typeof v === 'string' ? v : '');

/** Short push text. The app's Notifications screen has the full wording. */
function message(n: Row): { title: string; body: string } {
  const d = n.data;
  const event = s(d.event_title) || 'Your event';
  const name = s(d.name) || 'A guest';
  switch (n.type) {
    case 'rsvp_yes':
      return { title: event, body: `${name} is going` };
    case 'rsvp_maybe':
      return { title: event, body: `${name} said maybe` };
    case 'rsvp_no':
      return { title: event, body: `${name} can’t make it` };
    case 'dish_claimed':
      return {
        title: event,
        body: d.changed
          ? `${name} changed their dish to ${s(d.dish)}`
          : `${name} will bring ${s(d.dish)}`,
      };
    case 'invited':
      return {
        title: 'You’re invited!',
        body: `${s(d.host_name) || 'A friend'} invited you to ${event}`,
      };
    case 'event_updated':
      return { title: event, body: 'The details changed. Tap to see what’s new.' };
    case 'event_cancelled':
      return { title: event, body: 'This event was cancelled.' };
    case 'post':
      return { title: `${event}: update from the host`, body: s(d.body) };
    case 'reminder':
      return { title: event, body: 'Is tomorrow! Tap for the details and what you’re bringing.' };
    case 'nudge':
      return { title: event, body: s(d.body) || 'The host could use a hand with the menu.' };
    case 'chat':
      return { title: event, body: `${s(d.name) || 'Someone'}: ${s(d.body)}` };
    default:
      return { title: event, body: 'You have an update.' };
  }
}

Deno.serve(async () => {
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false },
    },
  );

  const { data: rows, error } = await db
    .from('notifications')
    .select('id, user_id, type, event_id, data')
    .is('pushed_at', null)
    .order('created_at')
    .limit(500);
  if (error) return new Response(error.message, { status: 500 });
  if (!rows?.length) return Response.json({ sent: 0 });

  const users = [...new Set(rows.map((r) => r.user_id))];
  const [{ data: tokens }, { data: profiles }] = await Promise.all([
    db.from('push_tokens').select('user_id, token').in('user_id', users),
    db.from('profiles').select('id, notify_prefs').in('id', users),
  ]);
  const prefs = new Map(
    (profiles ?? []).map((p) => [p.id, (p.notify_prefs ?? {}) as Record<string, boolean>]),
  );

  const messages: { to: string; title: string; body: string; data: unknown; sound: 'default' }[] =
    [];
  for (const n of rows as Row[]) {
    const pref = PREF[n.type];
    if (pref && prefs.get(n.user_id)?.[pref] === false) continue;
    const { title, body } = message(n);
    for (const t of (tokens ?? []).filter((t) => t.user_id === n.user_id)) {
      messages.push({
        to: t.token,
        title,
        body,
        data: { event_id: n.event_id, type: n.type },
        sound: 'default',
      });
    }
  }

  // Mark first, so a slow Expo response never causes duplicate pushes.
  await db
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .in(
      'id',
      rows.map((r) => r.id),
    );

  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(chunk),
    });
    const json = (await res.json().catch(() => ({}))) as {
      data?: { status: string; details?: { error?: string } }[];
    };
    json.data?.forEach((r, j) => {
      if (r.status === 'error' && r.details?.error === 'DeviceNotRegistered')
        dead.push(chunk[j]!.to);
    });
  }
  if (dead.length) await db.from('push_tokens').delete().in('token', dead);

  return Response.json({
    notifications: rows.length,
    sent: messages.length,
    removedTokens: dead.length,
  });
});
