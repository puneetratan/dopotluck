import {
  defaultThemeTokens,
  toCreateEventPayload,
  type EventInput,
  type EventStatus,
  type EventType,
  type PartyOptionsRow,
  type Template,
  type Theme,
  type ThemeTokens,
} from '@dopotluck/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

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
  claimed_by: string | null;
};
export type MenuCategory = { id: string; name: string; slot_count: number; sort: number };
export type EventDetail = EventSummary & {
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
           address_visibility, allow_guest_dishes, party_options,
           menu_categories (id, name, slot_count, sort),
           menu_items (id, category_id, name, claimed_by)`,
        )
        .eq('id', id)
        .single();
      if (error) throw error;
      const e = data as EventDetail;
      e.menu_categories.sort((a, b) => a.sort - b.sort);
      return e;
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

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: EventInput) => {
      const { data, error } = await supabase.rpc('create_event', {
        p_event: toCreateEventPayload(input),
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.myEvents }),
  });
}
