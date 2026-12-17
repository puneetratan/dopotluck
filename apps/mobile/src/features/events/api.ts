import {
  defaultThemeTokens,
  toCreateEventPayload,
  toDishColumns,
  toEventUpdate,
  type DishInput,
  type EventInput,
  type EventStatus,
  type EventType,
  type PartyOptionsRow,
  type Template,
  type Theme,
  type ThemeTokens,
} from '@dopotluck/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { syncCover } from '@/features/media/cover';
import { supabase } from '@/lib/supabase';

export const keys = {
  templates: ['templates'] as const,
  themes: ['themes'] as const,
  profile: (id: string) => ['profile', id] as const,
  myEvents: ['events', 'mine'] as const,
  event: (id: string) => ['events', id] as const,
  address: (id: string) => ['events', id, 'address'] as const,
};

export function useTemplates() {
  return useQuery({
    queryKey: keys.templates,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('templates')
        .select('id, name, event_type, theme_id, menu, party_options, default_time, description')
        .order('sort');
      if (error) throw error;
      return data as Template[];
    },
  });
}

export function useThemes() {
  return useQuery({
    queryKey: keys.themes,
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('themes')
        .select('id, name, tokens, is_premium')
        .order('sort');
      if (error) throw error;
      return data as Theme[];
    },
  });
}

/** Look up a theme's colours, falling back to the default look. */
export function useThemeTokens(themeId: string | null | undefined): ThemeTokens {
  const themes = useThemes();
  return themes.data?.find((t) => t.id === themeId)?.tokens ?? defaultThemeTokens;
}

export type Profile = { id: string; display_name: string; avatar_url: string | null };

export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: keys.profile(userId ?? ''),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url')
        .eq('id', userId!)
        .single();
      if (error) throw error;
      return data as Profile;
    },
  });
}

export function useUpdateDisplayName(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: name.trim() })
        .eq('id', userId!);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.profile(userId ?? '') }),
  });
}

export type EventSummary = {
  id: string;
  host_id: string;
  type: EventType;
  status: EventStatus;
  title: string;
  starts_at: string;
  timezone: string;
  location_name: string | null;
  theme_id: string | null;
};

/** Upcoming events you host or are invited to (row-level security picks which). */
export function useMyEvents() {
  return useQuery({
    queryKey: keys.myEvents,
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const { data, error } = await supabase
        .from('events')
        .select('id, host_id, type, status, title, starts_at, timezone, location_name, theme_id')
        .gte('starts_at', since)
        .neq('status', 'cancelled')
        .order('starts_at');
      if (error) throw error;
      return data as EventSummary[];
    },
  });
}

export type MenuItem = {
  id: string;
  category_id: string | null;
  name: string | null;
  description: string | null;
  serves: number | null;
  diet_tags: string[];
  allergens: string[];
  provider: 'guest' | 'host' | 'vendor';
  created_by: string | null;
  claimed_by: string | null;
  assigned_by: string | null;
  assignment_state: 'pending' | 'accepted' | 'declined' | null;
  created_at: string;
  claimer: { name: string | null; user_id: string | null } | null;
};
export type MenuCategory = { id: string; name: string; slot_count: number; sort: number };
export type EventDetail = EventSummary & {
  template_id: string | null;
  cover_url: string | null;
  description: string | null;
  address_visibility: 'all' | 'going';
  allow_guest_dishes: boolean;
  party_options: PartyOptionsRow;
  menu_categories: MenuCategory[];
  menu_items: MenuItem[];
};

export function useEvent(id: string) {
  return useQuery({
    queryKey: keys.event(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select(
          `id, host_id, type, status, title, description, starts_at, timezone, location_name, theme_id,
           template_id, address_visibility, allow_guest_dishes, party_options, cover_url,
           menu_categories (id, name, slot_count, sort),
           menu_items (id, category_id, name, description, serves, diet_tags, allergens, provider,
                       created_by, claimed_by, assigned_by, assignment_state, created_at,
                       claimer:invites!claimed_by (name, user_id))`,
        )
        .eq('id', id)
        .single();
      if (error) throw error;
      // claimer is a single row (many-to-one), which the client's type inference sees as a list.
      const e = data as unknown as EventDetail;
      e.menu_categories.sort((a, b) => a.sort - b.sort);
      e.menu_items.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return e;
    },
  });
}

/** Display names of people you share an event with (profile_cards view). */
export function usePeople(ids: (string | null | undefined)[]) {
  const wanted = [...new Set(ids.filter((x): x is string => !!x))].sort();
  return useQuery({
    queryKey: ['people', wanted],
    enabled: wanted.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profile_cards')
        .select('id, display_name')
        .in('id', wanted);
      if (error) throw error;
      return Object.fromEntries(
        (data as { id: string; display_name: string }[]).map((p) => [p.id, p.display_name]),
      );
    },
  });
}

/** Address for hosts, and for guests once allowed (see event_address in the schema). */
export function useEventAddress(id: string) {
  return useQuery({
    queryKey: keys.address(id),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('event_address', { p_event_id: id });
      if (error) throw error;
      const rows = data as { address: string | null }[];
      return rows[0]?.address ?? null;
    },
  });
}

/**
 * Publishes the event, then uploads its cover photo. If only the photo fails, the event
 * is still published: `coverError` says so, and the host can add it again from Edit.
 */
export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, cover }: { input: EventInput; cover: string | null }) => {
      const { data, error } = await supabase.rpc('create_event', {
        p_event: toCreateEventPayload(input),
      });
      if (error) throw error;
      const id = data as string;
      let coverError: string | null = null;
      try {
        await syncCover(id, cover, null);
      } catch (e) {
        coverError = (e as Error).message;
      }
      return { id, coverError };
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.myEvents }),
  });
}

/** Saves the event, then its cover photo (`before` is the cover when the form opened). */
export function useUpdateEvent(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { input: EventInput; cover: string | null; before: string | null }) => {
      const { error } = await supabase.from('events').update(toEventUpdate(v.input)).eq('id', id);
      if (error) throw error;
      await syncCover(id, v.cover, v.before);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

/** Cancels the event; an optional message is posted as an update for guests. */
export function useCancelEvent(id: string, userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (message: string) => {
      const { error } = await supabase.from('events').update({ status: 'cancelled' }).eq('id', id);
      if (error) throw error;
      if (message.trim()) {
        const { error: postError } = await supabase
          .from('event_posts')
          .insert({ event_id: id, author_id: userId, body: message.trim() });
        if (postError) throw postError;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

/** Host menu changes: add an open slot, add a category, remove an open slot. */
export function useMenuActions(eventId: string, userId: string | undefined) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: keys.event(eventId) });
  const addSlot = useMutation({
    mutationFn: async (categoryId: string) => {
      const { error } = await supabase
        .from('menu_items')
        .insert({ event_id: eventId, category_id: categoryId, created_by: userId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  const addCategory = useMutation({
    mutationFn: async ({ name, sort }: { name: string; sort: number }) => {
      const { data, error } = await supabase
        .from('menu_categories')
        .insert({ event_id: eventId, name: name.trim(), slot_count: 1, sort })
        .select('id')
        .single();
      if (error) throw error;
      const { error: slotError } = await supabase
        .from('menu_items')
        .insert({ event_id: eventId, category_id: data.id, created_by: userId });
      if (slotError) throw slotError;
    },
    onSuccess: refresh,
  });

  const removeItem = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { addSlot, addCategory, removeItem };
}

/**
 * Saves a dish. The host fills a slot directly; a guest claims an open slot with
 * claim_slot (so two people can't take the same one), then adds the details.
 */
export function useSaveDish(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      itemId,
      dish,
      asHost,
      claimFirst,
    }: {
      itemId: string;
      dish: DishInput;
      asHost: boolean;
      claimFirst: boolean;
    }) => {
      if (claimFirst && !asHost) {
        const { error } = await supabase.rpc('claim_slot', {
          p_item_id: itemId,
          p_name: dish.name,
        });
        if (error) throw error;
      }
      const columns = asHost
        ? { ...toDishColumns(dish), provider: 'host' as const }
        : toDishColumns(dish);
      const { error } = await supabase.from('menu_items').update(columns).eq('id', itemId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.event(eventId) }),
  });
}

/** Gives a dish up: the slot goes back to open. */
export function useReleaseDish(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, asHost }: { itemId: string; asHost: boolean }) => {
      const reset = {
        name: null,
        description: null,
        serves: null,
        diet_tags: [],
        allergens: [],
        claimed_by: null,
        ...(asHost ? { provider: 'guest' as const } : {}),
      };
      const { error } = await supabase.from('menu_items').update(reset).eq('id', itemId);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.event(eventId) }),
  });
}

/** Adds a new dish to a category (host: brings it; guest: needs the host to allow guest dishes). */
export function useAddDish(eventId: string, userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      categoryId,
      dish,
      asHost,
    }: {
      categoryId: string;
      dish: DishInput;
      asHost: boolean;
    }) => {
      let claimedBy: string | null = null;
      if (!asHost) {
        const { data, error } = await supabase
          .from('invites')
          .select('id')
          .eq('event_id', eventId)
          .eq('user_id', userId!)
          .is('removed_at', null)
          .single();
        if (error) throw error;
        claimedBy = data.id;
      }
      const { error } = await supabase.from('menu_items').insert({
        event_id: eventId,
        category_id: categoryId,
        created_by: userId,
        claimed_by: claimedBy,
        provider: asHost ? 'host' : 'guest',
        ...toDishColumns(dish),
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.event(eventId) }),
  });
}

export type MyInvite = {
  id: string;
  rsvp: {
    status: 'yes' | 'maybe' | 'no';
    adults: number;
    kids: number;
    dietary_note: string | null;
    plus_one_names: string[];
  } | null;
};

/** The signed-in guest's own invite and RSVP for this event. */
export function useMyInvite(eventId: string, userId: string | undefined) {
  return useQuery({
    queryKey: ['events', eventId, 'my-invite', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('invites')
        .select('id, rsvp:rsvps (status, adults, kids, dietary_note, plus_one_names)')
        .eq('event_id', eventId)
        .eq('user_id', userId!)
        .is('removed_at', null)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as MyInvite | null;
    },
  });
}

export function useSaveRsvp(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: {
      inviteId: string;
      status: 'yes' | 'maybe' | 'no';
      adults: number;
      kids: number;
      dietaryNote?: string | null;
      plusOneNames?: string[];
    }) => {
      const { error } = await supabase.from('rsvps').upsert(
        {
          invite_id: r.inviteId,
          status: r.status,
          adults: r.status === 'no' ? 0 : r.adults,
          kids: r.status === 'no' ? 0 : r.kids,
          dietary_note: r.dietaryNote ?? null,
          plus_one_names:
            r.status === 'no'
              ? []
              : (r.plusOneNames ?? [])
                  .map((n) => n.trim())
                  .filter(Boolean)
                  .slice(0, 10),
          via: 'app',
        },
        { onConflict: 'invite_id' },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['events'] });
      qc.invalidateQueries({ queryKey: keys.address(eventId) });
      // Going/Maybe opens the group chat; No closes it.
      qc.invalidateQueries({ queryKey: ['chat', eventId] });
    },
  });
}

export type Post = { id: string; body: string; created_at: string; author_id: string | null };

export function usePosts(eventId: string) {
  return useQuery({
    queryKey: ['events', eventId, 'posts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_posts')
        .select('id, body, created_at, author_id')
        .eq('event_id', eventId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as Post[];
    },
  });
}

export function useAddPost(eventId: string, userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase
        .from('event_posts')
        .insert({ event_id: eventId, author_id: userId, body: body.trim() });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['events', eventId, 'posts'] }),
  });
}

/** Deletes the event for everyone (primary host only). */
export function useDeleteEvent(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('events').delete().eq('id', eventId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.removeQueries({ queryKey: keys.event(eventId) });
      qc.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

/** Keeps an open event screen current: menu claims, RSVPs and posts arrive live. */
export function useEventLive(eventId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ['events', eventId] });
    const filter = `event_id=eq.${eventId}`;
    const channel = supabase
      .channel(`event:${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items', filter },
        refresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_posts', filter },
        refresh,
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rsvps' }, refresh)
      // Chat: the unread count and last message on the event screen.
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_messages', filter },
        () => qc.invalidateQueries({ queryKey: ['chat', eventId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, qc]);
}

/** Host puts a guest down for an open slot; the guest accepts or declines. */
export function useAssignments(eventId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ['events'] });
  const assign = useMutation({
    mutationFn: async (a: { itemId: string; inviteId: string; dish?: string }) => {
      const { error } = await supabase.rpc('assign_slot', {
        p_item_id: a.itemId,
        p_invite_id: a.inviteId,
        p_dish: a.dish?.trim() || null,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const respond = useMutation({
    mutationFn: async (r: { itemId: string; accept: boolean }) => {
      const { error } = await supabase.rpc('respond_assignment', {
        p_item_id: r.itemId,
        p_accept: r.accept,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { assign, respond, eventId };
}
