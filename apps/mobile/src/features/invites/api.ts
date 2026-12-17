import { inviteUrl, type InviteChannel, type RsvpStatus } from '@dopotluck/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { reachableUrl } from '@/lib/dev-host';
import { supabase } from '@/lib/supabase';

export const siteUrl = reachableUrl(process.env.EXPO_PUBLIC_SITE_URL ?? 'https://dopotluck.com');

export const inviteKeys = {
  list: (eventId: string) => ['events', eventId, 'invites'] as const,
  shareLink: (eventId: string) => ['events', eventId, 'share-link'] as const,
  friends: (eventId: string) => ['events', eventId, 'friends'] as const,
};

/** The event's "anyone with this link can RSVP" URL (hosts only). */
export function useShareLink(eventId: string) {
  return useQuery({
    queryKey: inviteKeys.shareLink(eventId),
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_share_token', { p_event_id: eventId });
      if (error) throw error;
      return inviteUrl(siteUrl, data as string);
    },
  });
}

export type Invite = {
  id: string;
  user_id: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
  channel: InviteChannel | null;
  created_at: string;
  rsvp: { status: RsvpStatus; adults: number; kids: number; plus_one_names: string[] } | null;
};

/** People invited to the event (not the share link itself), with their RSVP. */
export function useInvites(eventId: string) {
  return useQuery({
    queryKey: inviteKeys.list(eventId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invites')
        .select(
          'id, user_id, name, phone, email, channel, created_at, rsvp:rsvps (status, adults, kids, plus_one_names)',
        )
        .eq('event_id', eventId)
        .is('removed_at', null)
        .neq('channel', 'link')
        .order('created_at');
      if (error) throw error;
      // rsvp is one row per invite (one-to-one), typed by the client as a list.
      return data as unknown as Invite[];
    },
  });
}

export type NewInvite = {
  name: string;
  phone?: string | null;
  email?: string | null;
  userId?: string | null;
  channel: InviteChannel;
};

export function useCreateInvites(eventId: string, hostId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (people: NewInvite[]) => {
      if (people.length === 0) return;
      const { error } = await supabase.from('invites').insert(
        people.map((p) => ({
          event_id: eventId,
          name: p.name,
          phone: p.phone ?? null,
          email: p.email ?? null,
          user_id: p.userId ?? null,
          channel: p.channel,
          invited_by: hostId,
        })),
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: inviteKeys.list(eventId) }),
  });
}

export type Friend = { userId: string; name: string; lastEvent: string };

/** dopotluck users you invited to your other events: quick re-invites. */
export function usePastFriends(eventId: string, hostId: string | undefined) {
  return useQuery({
    queryKey: inviteKeys.friends(eventId),
    enabled: !!hostId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invites')
        .select('user_id, name, created_at, event:events!inner (id, title, host_id)')
        .eq('event.host_id', hostId!)
        .neq('event_id', eventId)
        .not('user_id', 'is', null)
        .is('removed_at', null)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const rows = data as unknown as {
        user_id: string;
        name: string | null;
        event: { title: string };
      }[];
      const seen = new Map<string, Friend>();
      for (const r of rows) {
        if (!seen.has(r.user_id)) {
          seen.set(r.user_id, {
            userId: r.user_id,
            name: r.name ?? 'Friend',
            lastEvent: r.event.title,
          });
        }
      }
      return [...seen.values()];
    },
  });
}

/** New share link; the old one stops working (personal links are unaffected). */
export function useResetShareLink(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('reset_share_link', { p_event_id: eventId });
      if (error) throw error;
      return inviteUrl(siteUrl, data as string);
    },
    onSuccess: (url) => qc.setQueryData(inviteKeys.shareLink(eventId), url),
  });
}
