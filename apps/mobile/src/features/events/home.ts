import type { EventStatus, EventType, RsvpStatus } from '@dopotluck/shared';
import { useQuery } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

type Row = {
  id: string;
  host_id: string;
  type: EventType;
  status: EventStatus;
  title: string;
  starts_at: string;
  timezone: string;
  location_name: string | null;
  theme_id: string | null;
  invites: {
    user_id: string | null;
    removed_at: string | null;
    rsvp: { status: RsvpStatus; adults: number; kids: number } | null;
  }[];
  menu_items: {
    name: string | null;
    provider: string;
    claimed_by: string | null;
    claimer: { user_id: string | null } | null;
  }[];
};

export type HomeEvent = {
  id: string;
  type: EventType;
  title: string;
  starts_at: string;
  timezone: string;
  location_name: string | null;
  theme_id: string | null;
  hosting: boolean;
  status: string; // the line under the title
  needsReply: boolean;
};

const SELECT = `id, host_id, type, status, title, starts_at, timezone, location_name, theme_id,
  invites (user_id, removed_at, rsvp:rsvps (status, adults, kids)),
  menu_items (name, provider, claimed_by, claimer:invites!claimed_by (user_id))`;

function summarize(e: Row, me: string): HomeEvent {
  const hosting = e.host_id === me;
  const guests = e.invites.filter((i) => !i.removed_at);
  const going = guests
    .filter((i) => i.rsvp?.status === 'yes')
    .reduce((n, i) => n + (i.rsvp!.adults ?? 0) + (i.rsvp!.kids ?? 0), 0);
  const maybe = guests.filter((i) => i.rsvp?.status === 'maybe').length;
  const filled = e.menu_items.filter((m) => m.name || m.claimed_by).length;
  let status: string;
  let needsReply = false;
  if (e.status === 'cancelled') status = 'Cancelled';
  else if (hosting) {
    const parts = [`${going} going`];
    if (maybe) parts.push(`${maybe} maybe`);
    if (e.menu_items.length) parts.push(`${filled} of ${e.menu_items.length} dishes claimed`);
    status = parts.join(' · ');
  } else {
    const mine = guests.find((i) => i.user_id === me);
    const dish = e.menu_items.find((m) => m.claimer?.user_id === me && m.name);
    if (!mine?.rsvp) {
      status = 'Reply needed';
      needsReply = true;
    } else if (dish) status = `You’re bringing: ${dish.name}`;
    else if (mine.rsvp.status === 'yes')
      status =
        e.type === 'potluck' && e.menu_items.length ? 'Going · nothing claimed yet' : 'Going';
    else status = mine.rsvp.status === 'maybe' ? 'Maybe' : 'Can’t go';
  }
  return {
    id: e.id,
    type: e.type,
    title: e.title,
    starts_at: e.starts_at,
    timezone: e.timezone,
    location_name: e.location_name,
    theme_id: e.theme_id,
    hosting,
    status,
    needsReply,
  };
}

/** Home: upcoming events (hosting and invited) and your recent past events. */
export function useHomeEvents(me: string | undefined) {
  return useQuery({
    queryKey: ['events', 'home', me],
    enabled: !!me,
    queryFn: async () => {
      // Web RSVPs left with this account's verified email join it first, so a guest who
      // answered on the website sees the event here. Never blocks the home screen.
      await supabase.rpc('link_my_invites').then(
        () => undefined,
        () => undefined,
      );
      const since = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
      const [upcoming, past] = await Promise.all([
        supabase
          .from('events')
          .select(SELECT)
          .gte('starts_at', since)
          .neq('status', 'draft')
          .order('starts_at'),
        supabase
          .from('events')
          .select(SELECT)
          .lt('starts_at', since)
          .eq('host_id', me!)
          .eq('status', 'published')
          .order('starts_at', { ascending: false })
          .limit(5),
      ]);
      if (upcoming.error) throw upcoming.error;
      if (past.error) throw past.error;
      const up = (upcoming.data as unknown as Row[]).map((e) => summarize(e, me!));
      const pastRows = past.data as unknown as Row[];
      return {
        hosting: up.filter((e) => e.hosting),
        invited: up.filter((e) => !e.hosting),
        past: pastRows.map((e) => ({
          ...summarize(e, me!),
          status: `${e.invites.filter((i) => i.rsvp?.status === 'yes').length} came · ${
            e.menu_items.filter((m) => m.name).length
          } dishes`,
        })),
      };
    },
  });
}
