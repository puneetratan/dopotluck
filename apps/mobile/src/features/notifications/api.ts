import type { NotificationType } from '@dopotluck/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';

export type AppNotification = {
  id: string;
  type: NotificationType;
  event_id: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

const keys = { list: ['notifications'] as const };

export function useNotifications() {
  return useQuery({
    queryKey: keys.list,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('id, type, event_id, data, read_at, created_at')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data as AppNotification[];
    },
  });
}

/** Unread count for the bell; refreshes live when a notification arrives. */
export function useUnreadCount(userId: string | undefined) {
  const qc = useQueryClient();
  const list = useNotifications();

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: keys.list });
          qc.invalidateQueries({ queryKey: ['events'] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  return (list.data ?? []).filter((n) => !n.read_at).length;
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | 'all') => {
      let q = supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null);
      if (ids !== 'all') q = q.in('id', ids);
      const { error } = await q;
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.list }),
  });
}
