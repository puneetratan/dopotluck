import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

// Show notifications while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: true,
  }),
});

/**
 * Asks for permission (once) and saves this device's Expo push token.
 * Needs a real device and an EAS project ID (app.config extra.eas.projectId);
 * without them it quietly does nothing, and the in-app list still works.
 */
export async function registerForPush(userId: string): Promise<'ok' | 'skipped' | 'denied'> {
  if (!Device.isDevice) return 'skipped';
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
  if (!projectId) return 'skipped';

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'dopotluck',
      importance: 3,
    }); // DEFAULT
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return 'denied';

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.from('push_tokens').upsert(
    {
      user_id: userId,
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'token' },
  );
  if (error) throw error;
  return 'ok';
}

/** Tapping a push opens the event it is about (or its chat, for chat messages). */
export function listenForPushTaps() {
  const open = (data: unknown) => {
    const { event_id: eventId, type } = (data ?? {}) as { event_id?: string; type?: string };
    if (!eventId) return;
    if (type === 'chat') router.push({ pathname: '/event/[id]/chat', params: { id: eventId } });
    else router.push({ pathname: '/event/[id]', params: { id: eventId } });
  };
  const last = Notifications.getLastNotificationResponse();
  if (last) open(last.notification.request.content.data);
  const sub = Notifications.addNotificationResponseReceivedListener((r) =>
    open(r.notification.request.content.data),
  );
  return () => sub.remove();
}
