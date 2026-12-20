import { Stack } from 'expo-router';

import { colors } from '@/ui/theme';

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { color: colors.ink },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'dopotluck' }} />
      <Stack.Screen name="new/index" options={{ title: 'Pick a template' }} />
      <Stack.Screen name="new/details" options={{ title: 'New event' }} />
      <Stack.Screen name="new/preview" options={{ title: 'Preview' }} />
      <Stack.Screen name="event/[id]/index" options={{ title: '' }} />
      <Stack.Screen name="event/[id]/edit" options={{ title: 'Edit event' }} />
      <Stack.Screen name="event/[id]/dish" options={{ title: 'Add your dish' }} />
      <Stack.Screen name="event/[id]/invite" options={{ title: 'Invite friends' }} />
      <Stack.Screen name="event/[id]/contacts" options={{ title: 'Pick from contacts' }} />
      <Stack.Screen name="event/[id]/nudge" options={{ title: 'Nudge guests' }} />
      <Stack.Screen name="event/[id]/host-again" options={{ title: 'Host again' }} />
      <Stack.Screen name="event/[id]/chat" options={{ title: 'Chat' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="profile" options={{ title: 'Profile' }} />
    </Stack>
  );
}
