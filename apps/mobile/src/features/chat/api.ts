import { CHAT_MAX_LENGTH } from '@dopotluck/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';

export type ChatMessage = {
  id: string;
  event_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export const chatKeys = {
  messages: (eventId: string) => ['chat', eventId, 'messages'] as const,
  unread: (eventId: string) => ['chat', eventId, 'unread'] as const,
  state: (eventId: string) => ['chat', eventId, 'state'] as const,
  blocks: ['blocks'] as const,
};

const PAGE = 200;

/** The latest messages, oldest first. Row-level security hides people you blocked. */
export function useMessages(eventId: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.messages(eventId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_messages')
        .select('id, event_id, sender_id, body, created_at')
        .eq('event_id', eventId)
        .order('created_at', { ascending: false })
        .limit(PAGE);
      if (error) throw error;
      return (data as ChatMessage[]).reverse();
    },
  });
}

/** New and removed messages arrive live while the chat (or event screen) is open. */
export function useChatLive(eventId: string, enabled = true) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      qc.invalidateQueries({ queryKey: chatKeys.messages(eventId) });
      qc.invalidateQueries({ queryKey: chatKeys.unread(eventId) });
    };
    const channel = supabase
      .channel(`chat:${eventId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_messages', filter: `event_id=eq.${eventId}` },
        refresh,
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventId, enabled, qc]);
}

export function useSendMessage(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (text: string) => {
      const body = text.trim().slice(0, CHAT_MAX_LENGTH);
      if (!body) return;
      const { error } = await supabase.from('event_messages').insert({ event_id: eventId, body });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chatKeys.messages(eventId) }),
  });
}

/** Your own message, or (for hosts) anyone's in your event. */
export function useDeleteMessage(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('event_messages').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: chatKeys.messages(eventId) }),
  });
}

/** Reports a message to the dopotluck team, optionally blocking its sender too. */
export function useReportMessage(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; reason: string; block: boolean }) => {
      const { error } = await supabase.rpc('report_message', {
        p_message_id: v.id,
        p_reason: v.reason,
        p_block: v.block,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: chatKeys.messages(eventId) });
      qc.invalidateQueries({ queryKey: chatKeys.blocks });
    },
  });
}

/** How many messages you haven't read yet in this event's chat. */
export function useUnread(eventId: string, enabled = true) {
  return useQuery({
    queryKey: chatKeys.unread(eventId),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('chat_unread', { p_event: eventId });
      if (error) throw error;
      return data as number;
    },
  });
}

export function useMarkRead(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('mark_chat_read', { p_event: eventId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.setQueryData(chatKeys.unread(eventId), 0);
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/** Whether you muted this event's chat (no notifications from it). */
export function useChatMuted(eventId: string, userId: string | undefined) {
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: chatKeys.state(eventId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chat_state')
        .select('muted')
        .eq('event_id', eventId)
        .eq('user_id', userId!)
        .maybeSingle();
      if (error) throw error;
      return { muted: data?.muted ?? false };
    },
  });
  const setMuted = useMutation({
    mutationFn: async (muted: boolean) => {
      const { error } = await supabase
        .from('chat_state')
        .upsert({ event_id: eventId, user_id: userId, muted }, { onConflict: 'event_id,user_id' });
      if (error) throw error;
    },
    onMutate: (muted) => qc.setQueryData(chatKeys.state(eventId), { muted }),
    onSettled: () => qc.invalidateQueries({ queryKey: chatKeys.state(eventId) }),
  });
  return { muted: state.data?.muted ?? false, setMuted };
}

/** People you blocked (Profile → Blocked people), and unblocking. */
export function useBlocks(userId: string | undefined) {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: chatKeys.blocks,
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('blocks')
        .select('blocked_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as { blocked_id: string; created_at: string }[];
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: chatKeys.blocks });
    qc.invalidateQueries({ queryKey: ['chat'] });
  };
  const block = useMutation({
    mutationFn: async (blockedId: string) => {
      const { error } = await supabase.from('blocks').insert({ blocked_id: blockedId });
      if (error && error.code !== '23505') throw error; // already blocked
    },
    onSuccess: refresh,
  });
  const unblock = useMutation({
    mutationFn: async (blockedId: string) => {
      const { error } = await supabase.from('blocks').delete().eq('blocked_id', blockedId);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  return { list, block, unblock };
}
