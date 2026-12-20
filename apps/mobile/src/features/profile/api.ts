import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** Push switches on the Profile screen (profiles.notify_prefs); missing = on. */
export const NOTIFY_PREFS = [
  { key: 'rsvps', label: 'RSVPs (going, maybe, can’t come)' },
  { key: 'dishes', label: 'Dish claims and changes' },
  { key: 'updates', label: 'Host updates and new invites' },
  { key: 'reminders', label: 'Event reminders' },
  { key: 'nudges', label: '“Still needed” nudges' },
  { key: 'chat', label: 'Group chat messages' },
] as const;
export type NotifyPrefKey = (typeof NOTIFY_PREFS)[number]['key'];

export const MY_DIET = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'gluten_free', label: 'Gluten-free' },
  { value: 'halal', label: 'Halal' },
  { value: 'nut_allergy', label: 'Nut allergy' },
  { value: 'dairy_free', label: 'Dairy-free' },
] as const;

export type MyProfile = {
  id: string;
  display_name: string;
  phone: string | null;
  email: string | null;
  dietary: string[];
  notify_prefs: Partial<Record<NotifyPrefKey, boolean>>;
};

const key = (id: string) => ['my-profile', id] as const;

export function useMyProfile(userId: string | undefined) {
  return useQuery({
    queryKey: key(userId ?? ''),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, phone, email, dietary, notify_prefs')
        .eq('id', userId!)
        .single();
      if (error) throw error;
      return data as MyProfile;
    },
  });
}

export function useUpdateProfile(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (
      patch: Partial<Pick<MyProfile, 'display_name' | 'dietary' | 'notify_prefs'>>,
    ) => {
      const { error } = await supabase.from('profiles').update(patch).eq('id', userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key(userId ?? '') });
      qc.invalidateQueries({ queryKey: ['profile', userId ?? ''] });
    },
  });
}

export function useHostedCount(userId: string | undefined) {
  return useQuery({
    queryKey: ['hosted-count', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('events')
        .select('id', { count: 'exact', head: true })
        .eq('host_id', userId!);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/** Deletes everything about the account, then signs out. */
export function useDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_account');
      if (error) throw error;
      await supabase.auth.signOut({ scope: 'local' });
      qc.clear();
    },
  });
}
