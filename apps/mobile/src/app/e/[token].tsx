import { useMutation } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { usePendingInvite } from '@/features/invites/pending-link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { colors, space, type } from '@/ui/theme';

/**
 * Opened from an invite link (dopotluck://e/<token> or https://dopotluck.com/e/<token>).
 * Signed in: joins the event and opens it. Signed out: remembers the link for
 * right after sign-in.
 */
export default function OpenInvite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session } = useSession();
  const setPending = usePendingInvite((s) => s.set);
  const accept = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('accept_invite', { p_token: token });
      if (error) throw error;
      return data as string;
    },
    onSuccess: (eventId) => router.replace({ pathname: '/event/[id]', params: { id: eventId } }),
  });
  const { mutate, isIdle } = accept;

  useEffect(() => {
    if (session && isIdle) mutate();
  }, [session, isIdle, mutate]);

  useEffect(() => {
    if (!session && token) setPending(token);
  }, [session, token, setPending]);

  if (!session) return <Redirect href="/sign-in" />;

  return (
    <View style={styles.screen}>
      {accept.error ? (
        <>
          <Text style={type.heading}>Couldn’t open this invite</Text>
          <Text style={[type.muted, { textAlign: 'center' }]}>{accept.error.message}</Text>
          <Button title="Go home" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} />
          <Text style={type.muted}>Opening your invite…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.background,
  },
});
