import { CHAT_MAX_LENGTH } from '@dopotluck/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useBlocks,
  useChatLive,
  useChatMuted,
  useDeleteMessage,
  useMarkRead,
  useMessages,
  useReportMessage,
  useSendMessage,
  type ChatMessage,
} from '@/features/chat/api';
import { useIsChatMember } from '@/features/chat/chat-card';
import { useEvent, usePeople } from '@/features/events/api';
import { timeAgo } from '@/features/notifications/format';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { colors, radius, space, type } from '@/ui/theme';

/** The event's group chat: hosts and guests who said Going or Maybe. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const me = session?.user.id;
  const event = useEvent(id);
  const member = useIsChatMember(id, me);
  const isMember = member.data === true;
  const messages = useMessages(id, isMember);
  useChatLive(id, isMember);
  const markRead = useMarkRead(id);
  const { muted, setMuted } = useChatMuted(id, me);

  // Opening the chat, and each new message while it's open, counts as read.
  const newest = messages.data?.at(-1)?.id;
  const { mutate: markReadNow } = markRead;
  useEffect(() => {
    if (isMember) markReadNow();
  }, [isMember, newest, markReadNow]);

  const title = event.data?.title ?? 'Chat';
  const header = (
    <Stack.Screen
      options={{
        title,
        headerRight: isMember
          ? () => (
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: muted }}
                accessibilityLabel={muted ? 'Unmute chat notifications' : 'Mute chat notifications'}
                onPress={() => setMuted.mutate(!muted)}
                hitSlop={8}
              >
                <Text style={styles.headerLink}>{muted ? 'Unmute' : 'Mute'}</Text>
              </Pressable>
            )
          : undefined,
      }}
    />
  );

  if (member.isPending || event.isPending) {
    return (
      <>
        {header}
        <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />
      </>
    );
  }
  if (!isMember) {
    return (
      <View style={styles.closed}>
        {header}
        <Text style={type.heading}>The chat is for guests who are coming</Text>
        <Text style={[type.muted, { textAlign: 'center' }]}>
          RSVP Going or Maybe to talk with the host and other guests.
        </Text>
        <Button title="Back to the event" variant="outline" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <>
      {header}
      <Conversation
        eventId={id}
        me={me!}
        isHost={event.data?.host_id === me}
        cancelled={event.data?.status === 'cancelled'}
        messages={messages.data ?? []}
        loading={messages.isPending}
        muted={muted}
      />
    </>
  );
}

function Conversation({
  eventId,
  me,
  isHost,
  cancelled,
  messages,
  loading,
  muted,
}: {
  eventId: string;
  me: string;
  isHost: boolean;
  cancelled: boolean;
  messages: ChatMessage[];
  loading: boolean;
  muted: boolean;
}) {
  const { bottom } = useSafeAreaInsets();
  const [text, setText] = useState('');
  const send = useSendMessage(eventId);
  const remove = useDeleteMessage(eventId);
  const report = useReportMessage(eventId);
  const { block } = useBlocks(me);
  const people = usePeople(messages.map((m) => m.sender_id));
  const name = (id: string) => (id === me ? 'You' : people.data?.[id] || 'Guest');
  // Newest at the bottom: the list is inverted, so it gets the messages newest first.
  const items = useMemo(() => [...messages].reverse(), [messages]);

  function submit() {
    const body = text.trim();
    if (!body || send.isPending) return;
    send.mutate(body, { onSuccess: () => setText('') });
  }

  function actions(m: ChatMessage) {
    const mine = m.sender_id === me;
    const options: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (mine || isHost) {
      options.push({
        text: mine ? 'Delete my message' : 'Remove message',
        style: 'destructive',
        onPress: () => remove.mutate(m.id),
      });
    }
    if (!mine) {
      options.push({ text: 'Report message', onPress: () => confirmReport(m) });
      options.push({
        text: `Block ${name(m.sender_id)}`,
        style: 'destructive',
        onPress: () => confirmBlock(m),
      });
    }
    options.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Message', m.body.length > 120 ? `${m.body.slice(0, 120)}…` : m.body, options);
  }

  function confirmReport(m: ChatMessage) {
    const send = (block: boolean) =>
      report.mutate(
        { id: m.id, reason: 'Reported in the app', block },
        {
          onSuccess: () =>
            Alert.alert('Thanks for reporting', 'The dopotluck team will review it.'),
        },
      );
    Alert.alert(
      'Report this message?',
      'The dopotluck team will review it. The sender isn’t told who reported it.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Report', onPress: () => send(false) },
        { text: 'Report and block', style: 'destructive', onPress: () => send(true) },
      ],
    );
  }

  function confirmBlock(m: ChatMessage) {
    Alert.alert(
      `Block ${name(m.sender_id)}?`,
      'You won’t see their messages or get notifications from them. They aren’t told. You can unblock them in Profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => block.mutate(m.sender_id) },
      ],
    );
  }

  const error = send.error ?? remove.error ?? report.error ?? block.error;

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" automaticOffset>
      {loading ? (
        <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />
      ) : (
        <FlatList
          inverted
          data={items}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            // Inverted lists flip their children too.
            <View style={[styles.empty, { transform: [{ scaleY: -1 }] }]}>
              <Text style={type.heading}>Say hi 👋</Text>
              <Text style={[type.muted, { textAlign: 'center' }]}>
                Everyone who’s going sees this chat: plan who brings what, share directions, or just
                get excited.
              </Text>
            </View>
          }
          renderItem={({ item: m, index }) => {
            const mine = m.sender_id === me;
            const next = items[index + 1]; // the one above it on screen
            const showName = !mine && next?.sender_id !== m.sender_id;
            return (
              <Pressable
                onLongPress={() => actions(m)}
                delayLongPress={300}
                accessibilityHint="Long press for options"
                style={[styles.row, mine ? styles.rowMine : styles.rowTheirs]}
              >
                {showName ? <Text style={styles.name}>{name(m.sender_id)}</Text> : null}
                <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                  <Text style={[styles.body, mine && { color: colors.surface }]}>{m.body}</Text>
                </View>
                <Text style={styles.time}>{timeAgo(m.created_at)}</Text>
              </Pressable>
            );
          }}
        />
      )}

      {error ? <Text style={styles.error}>{error.message}</Text> : null}
      {muted ? <Text style={styles.mutedNote}>Notifications from this chat are muted.</Text> : null}

      {cancelled ? (
        <Text style={[styles.mutedNote, { paddingBottom: space.md + bottom }]}>
          This event was cancelled, so the chat is read-only.
        </Text>
      ) : (
        <View style={[styles.composer, { paddingBottom: space.sm + bottom }]}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Message everyone"
            placeholderTextColor={colors.inkMuted}
            multiline
            maxLength={CHAT_MAX_LENGTH}
            accessibilityLabel="Message"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            onPress={submit}
            disabled={!text.trim() || send.isPending}
            style={[styles.send, (!text.trim() || send.isPending) && { opacity: 0.4 }]}
          >
            <Text style={styles.sendText}>Send</Text>
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  headerLink: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  closed: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    padding: space.lg,
  },
  list: { padding: space.md, gap: space.xs, flexGrow: 1 },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    padding: space.lg,
  },
  row: { maxWidth: '82%', gap: 2, marginVertical: 2 },
  rowMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  name: { fontSize: 12, fontWeight: '600', color: colors.inkMuted, marginLeft: space.sm },
  bubble: { borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 4,
  },
  body: { fontSize: 16, color: colors.ink },
  time: { fontSize: 11, color: colors.inkMuted, marginHorizontal: space.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 16,
    color: colors.ink,
  },
  send: {
    height: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: colors.surface, fontWeight: '700' },
  error: { color: colors.danger, textAlign: 'center', paddingHorizontal: space.md },
  mutedNote: {
    color: colors.inkMuted,
    textAlign: 'center',
    fontSize: 13,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
});
