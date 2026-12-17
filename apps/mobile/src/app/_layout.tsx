import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { usePendingInvite } from '@/features/invites/pending-link';
import { listenForPushTaps, registerForPush } from '@/features/notifications/push';
import { SessionProvider, useSession } from '@/providers/session';
import { colors } from '@/ui/theme';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <KeyboardProvider>
        <SessionProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </SessionProvider>
      </KeyboardProvider>
    </QueryClientProvider>
  );
}

function RootNavigator() {
  const { session, loading } = useSession();
  const userId = session?.user.id;
  const pending = usePendingInvite((s) => s.token);
  const clearPending = usePendingInvite((s) => s.set);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Once signed in: push notifications, and any invite link opened before sign-in.
  useEffect(() => {
    if (!userId) return;
    registerForPush(userId).catch(() => {
      /* push is optional; the in-app list still works */
    });
    return listenForPushTaps();
  }, [userId]);

  useEffect(() => {
    if (userId && pending) {
      clearPending(null);
      router.push({ pathname: '/e/[token]', params: { token: pending } });
    }
  }, [userId, pending, clearPending]);

  if (loading) return null;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Screen name="e/[token]" />
    </Stack>
  );
}
