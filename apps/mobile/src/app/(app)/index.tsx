import { useQuery } from '@tanstack/react-query';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

type TemplateRow = { id: string; name: string; event_type: 'potluck' | 'party' };

/** Placeholder Home: proves sign-in and database reads work end to end. */
export default function Home() {
  const { session } = useSession();
  const templates = useQuery({
    queryKey: ['templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('templates')
        .select('id, name, event_type')
        .order('sort');
      if (error) throw error;
      return data as TemplateRow[];
    },
  });

  return (
    <View style={styles.screen}>
      <Text style={type.title}>Welcome!</Text>
      <Text style={type.muted}>Signed in as {session?.user.phone || session?.user.email}</Text>

      <Text style={[type.heading, styles.section]}>Start from a template</Text>
      {templates.error ? <Text style={styles.error}>{templates.error.message}</Text> : null}
      <FlatList
        data={templates.data ?? []}
        keyExtractor={(t) => t.id}
        refreshing={templates.isFetching}
        onRefresh={() => templates.refetch()}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={type.body}>{item.name}</Text>
            <Text style={type.muted}>{item.event_type === 'potluck' ? 'Potluck' : 'Party'}</Text>
          </View>
        )}
      />

      <Button title="Sign out" variant="outline" onPress={() => supabase.auth.signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: space.md, gap: space.sm },
  section: { marginTop: space.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.md,
    marginBottom: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  error: { color: colors.danger },
});
