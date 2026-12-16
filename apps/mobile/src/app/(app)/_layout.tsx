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
      <Stack.Screen name="event/[id]" options={{ title: '' }} />
    </Stack>
  );
}
