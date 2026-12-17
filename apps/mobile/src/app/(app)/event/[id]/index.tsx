import { ALLERGENS, DIET_TAGS, formatEventWhen } from '@dopotluck/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import {
  useEvent,
  useEventAddress,
  useAssignments,
  useEventLive,
  useMenuActions,
  usePeople,
  useThemeTokens,
  type EventDetail,
  type MenuItem,
} from '@/features/events/api';
import { useInvites } from '@/features/invites/api';
import { RsvpCard, Updates } from '@/features/events/event-sections';
import { coverInk, ThemeCover } from '@/features/events/theme-cover';
import { coverSource } from '@/features/media/cover';
import { ChatCard } from '@/features/chat/chat-card';
import { useSession } from '@/providers/session';
import { Button } from '@/ui/button';
import { fieldStyles, Section } from '@/ui/fields';
import { ModalBackdrop } from '@/ui/modal-backdrop';
import { colors, radius, space, type } from '@/ui/theme';

const dietLabel = Object.fromEntries(DIET_TAGS.map((t) => [t.value, t.label]));
const allergenLabel = Object.fromEntries(ALLERGENS.map((t) => [t.value, t.label.toLowerCase()]));

const isOpen = (m: MenuItem) => !m.name && !m.claimed_by;

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const me = session?.user.id;
  const event = useEvent(id);
  const address = useEventAddress(id);
  const tokens = useThemeTokens(event.data?.theme_id);
  const people = usePeople([event.data?.host_id]);
  useEventLive(id);
  const [openedAt] = useState(() => Date.now());
  // Android draws under the navigation bar: end the page above it.
  const { bottom } = useSafeAreaInsets();

  if (event.isPending)
    return <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />;
  if (event.error) return <Text style={styles.error}>{event.error.message}</Text>;

  const e = event.data;
  const isHost = e.host_id === me;
  const cancelled = e.status === 'cancelled';
  const hostName = people.data?.[e.host_id] || 'Host';
  const past = new Date(e.starts_at).getTime() < openedAt - 12 * 3600 * 1000;
  const photo = coverSource(e.cover_url);
  const ink = coverInk(tokens, photo);

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingBottom: space.xl + bottom }]}
      keyboardShouldPersistTaps="handled"
      bottomOffset={space.lg}
    >
      <Stack.Screen
        options={{
          title: '',
          headerRight: () =>
            isHost && !cancelled ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => router.push({ pathname: '/event/[id]/edit', params: { id } })}
              >
                <Text style={styles.headerLink}>Edit</Text>
              </Pressable>
            ) : null,
        }}
      />

      {cancelled ? (
        <View style={styles.cancelled}>
          <Text style={styles.cancelledText}>This event was cancelled.</Text>
        </View>
      ) : null}

      <View style={styles.coverWrap}>
        <ThemeCover tokens={tokens} photo={photo} height={photo ? 200 : 160} iconSize={56}>
          <Text style={[styles.kicker, { color: ink }]}>
            {e.type === 'potluck' ? 'Potluck' : 'Party'} ·{' '}
            {isHost ? 'you’re hosting' : `hosted by ${hostName}`}
          </Text>
          <Text style={[styles.title, { color: ink }]}>{e.title}</Text>
          <Text style={[styles.when, { color: ink }]}>
            {formatEventWhen(e.starts_at, e.timezone)}
          </Text>
        </ThemeCover>
      </View>

      <Section title="Where">
        {e.location_name ? <Text style={type.body}>{e.location_name}</Text> : null}
        {address.data ? (
          <Text style={type.body}>{address.data}</Text>
        ) : (
          <Text style={type.muted}>
            {isHost ? 'No address added.' : 'The address appears once you RSVP Going.'}
          </Text>
        )}
        {isHost && address.data ? (
          <Text style={type.muted}>
            {e.address_visibility === 'going'
              ? 'Only guests who are going see the address.'
              : 'Everyone invited sees the address.'}
          </Text>
        ) : null}
      </Section>

      {e.description ? (
        <Section title="About">
          <Text style={type.body}>{e.description}</Text>
        </Section>
      ) : null}

      {e.menu_categories.length > 0 || (isHost && e.type === 'potluck') ? (
        <Menu event={e} me={me} isHost={isHost} hostName={hostName} readOnly={cancelled} />
      ) : null}

      {!isHost && !cancelled && !past ? (
        <RsvpCard eventId={e.id} userId={me} allowPlusOnes={!!e.party_options.allow_plus_ones} />
      ) : null}

      {isHost && !cancelled && !past ? (
        <View style={styles.hostActions}>
          <Button
            title="Invite friends"
            onPress={() => router.push({ pathname: '/event/[id]/invite', params: { id } })}
            style={{ flex: 1 }}
          />
          <Button
            title="Nudge"
            variant="outline"
            onPress={() => router.push({ pathname: '/event/[id]/nudge', params: { id } })}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}
      {isHost && past ? (
        <Button
          title="Host again"
          onPress={() => router.push({ pathname: '/event/[id]/host-again', params: { id } })}
        />
      ) : null}

      <ChatCard eventId={e.id} userId={me} />

      <Updates eventId={e.id} userId={me} isHost={isHost} readOnly={cancelled} />

      {isHost ? <Guests eventId={e.id} /> : null}
    </KeyboardAwareScrollView>
  );
}

function Menu({
  event: e,
  me,
  isHost,
  hostName,
  readOnly,
}: {
  event: EventDetail;
  me: string | undefined;
  isHost: boolean;
  hostName: string;
  readOnly: boolean;
}) {
  const { addSlot, addCategory, removeItem } = useMenuActions(e.id, me);
  const { assign, respond } = useAssignments(e.id);
  const [newCategory, setNewCategory] = useState('');
  const [assigning, setAssigning] = useState<MenuItem | null>(null);

  const items = (catId: string) => e.menu_items.filter((m) => m.category_id === catId);
  const isMine = (m: MenuItem) =>
    isHost ? m.provider === 'host' : !!m.claimer?.user_id && m.claimer.user_id === me;
  const who = (m: MenuItem) =>
    m.provider === 'host' ? `${hostName} (host)` : (m.claimer?.name ?? 'A guest');

  const stillNeeded = e.menu_categories
    .map((c) => ({ name: c.name, n: items(c.id).filter(isOpen).length }))
    .filter((c) => c.n > 0);

  const openDish = (params: { itemId?: string; categoryId?: string }) =>
    router.push({ pathname: '/event/[id]/dish', params: { id: e.id, ...params } });

  const confirmRemove = (m: MenuItem) =>
    Alert.alert('Remove this slot?', undefined, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => removeItem.mutate(m.id) },
    ]);

  const submitCategory = () => {
    const name = newCategory.trim();
    if (!name) return;
    const sort = Math.max(-1, ...e.menu_categories.map((c) => c.sort)) + 1;
    addCategory.mutate({ name, sort }, { onSuccess: () => setNewCategory('') });
  };

  const mutationError =
    addSlot.error ?? addCategory.error ?? removeItem.error ?? respond.error ?? assign.error;

  return (
    <Section
      title="Menu"
      right={
        <Text style={type.muted}>
          {e.menu_items.length - e.menu_items.filter(isOpen).length} of {e.menu_items.length}{' '}
          claimed
        </Text>
      }
    >
      {e.menu_items.length > 0 ? (
        <Text style={stillNeeded.length ? styles.needed : styles.allSet}>
          {stillNeeded.length
            ? `Still needed: ${stillNeeded.map((c) => `${c.n} ${c.name.toLowerCase()}`).join(', ')}`
            : 'Every dish is covered!'}
        </Text>
      ) : null}

      {e.menu_categories.map((c) => (
        <View key={c.id} style={styles.cat}>
          <Text style={styles.catName}>{c.name}</Text>
          {items(c.id).map((m) => {
            const open = isOpen(m);
            const mine = isMine(m);
            const tags = [
              ...m.diet_tags.map((t) => dietLabel[t] ?? t),
              m.allergens.length
                ? `contains ${m.allergens.map((a) => allergenLabel[a] ?? a).join(', ')}`
                : null,
              m.serves ? `serves ${m.serves}` : null,
            ].filter(Boolean);
            return (
              <View key={m.id} style={styles.dish}>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: open ? '#BFAFD3' : mine ? colors.primary : colors.success },
                  ]}
                >
                  <Text style={styles.avatarText}>
                    {open ? '?' : mine ? 'You' : (who(m)[0] ?? '?')}
                  </Text>
                </View>
                <View style={styles.dishText}>
                  <Text style={[styles.dishName, open && { color: colors.inkMuted }]}>
                    {open ? 'Open slot' : (m.name ?? 'Claimed')}
                  </Text>
                  <Text style={type.muted} numberOfLines={2}>
                    {open
                      ? 'Nobody yet'
                      : m.assignment_state === 'pending'
                        ? `Asked ${mine && !isHost ? 'you' : who(m)} · waiting for a reply`
                        : [mine ? 'You' : who(m), ...tags].join(' · ')}
                  </Text>
                </View>
                {readOnly ? null : open ? (
                  <View style={styles.dishActions}>
                    <SmallButton label="I’ll bring" onPress={() => openDish({ itemId: m.id })} />
                    {isHost ? (
                      <SmallButton label="Assign" outline onPress={() => setAssigning(m)} />
                    ) : null}
                    {isHost ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove slot"
                        hitSlop={8}
                        onPress={() => confirmRemove(m)}
                      >
                        <Text style={styles.remove}>✕</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : m.assignment_state === 'pending' && mine && !isHost ? (
                  <View style={styles.dishActions}>
                    <SmallButton
                      label="Accept"
                      onPress={() => respond.mutate({ itemId: m.id, accept: true })}
                    />
                    <SmallButton
                      label="Can’t"
                      outline
                      onPress={() => respond.mutate({ itemId: m.id, accept: false })}
                    />
                  </View>
                ) : mine ? (
                  <SmallButton label="Edit" outline onPress={() => openDish({ itemId: m.id })} />
                ) : null}
              </View>
            );
          })}
          {readOnly ? null : isHost ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => addSlot.mutate(c.id)}
              disabled={addSlot.isPending}
            >
              <Text style={styles.addLink}>+ Add a {c.name.toLowerCase()} slot</Text>
            </Pressable>
          ) : e.allow_guest_dishes ? (
            <Pressable accessibilityRole="button" onPress={() => openDish({ categoryId: c.id })}>
              <Text style={styles.addLink}>+ Add my own dish</Text>
            </Pressable>
          ) : null}
        </View>
      ))}

      {isHost && !readOnly ? (
        <View style={styles.addRow}>
          <TextInput
            style={[fieldStyles.input, { flex: 1 }]}
            value={newCategory}
            onChangeText={setNewCategory}
            placeholder="New category, e.g. Drinks"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="New menu category"
            onSubmitEditing={submitCategory}
            returnKeyType="done"
            maxLength={40}
          />
          <Button
            title="Add"
            variant="outline"
            onPress={submitCategory}
            loading={addCategory.isPending}
            disabled={!newCategory.trim()}
          />
        </View>
      ) : null}
      {mutationError ? <Text style={styles.error}>{mutationError.message}</Text> : null}
      {assigning ? (
        <AssignDialog
          eventId={e.id}
          category={e.menu_categories.find((c) => c.id === assigning.category_id)?.name ?? 'dish'}
          busy={assign.isPending}
          onClose={() => setAssigning(null)}
          onAssign={(inviteId, dish) =>
            assign.mutate(
              { itemId: assigning.id, inviteId, dish },
              { onSuccess: () => setAssigning(null) },
            )
          }
        />
      ) : null}
    </Section>
  );
}

const RSVP_LABEL = { yes: 'Going', maybe: 'Maybe', no: 'Can’t go' } as const;
const VIA_LABEL: Record<string, string> = {
  sms: 'by text',
  email: 'by email',
  app: 'in the app',
  contacts: 'from contacts',
  web: 'via link',
  legacy: 'old app',
};

/** Who's invited and what they said (host view). */
function Guests({ eventId }: { eventId: string }) {
  const invites = useInvites(eventId);
  const list = invites.data ?? [];
  if (invites.isPending) return null;
  const count = (s: 'yes' | 'maybe' | 'no') => list.filter((i) => i.rsvp?.status === s).length;
  const noReply = list.filter((i) => !i.rsvp).length;
  const heads = list
    .filter((i) => i.rsvp?.status === 'yes')
    .reduce((n, i) => n + (i.rsvp!.adults ?? 0) + (i.rsvp!.kids ?? 0), 0);

  return (
    <Section title="Guests" right={<Text style={type.muted}>{list.length} invited</Text>}>
      {list.length === 0 ? (
        <Text style={type.muted}>
          Nobody invited yet. Share the link or pick from your contacts.
        </Text>
      ) : (
        <>
          <Text style={styles.tally}>
            {count('yes')} going{heads > count('yes') ? ` (${heads} people)` : ''} ·{' '}
            {count('maybe')} maybe · {count('no')} can’t · {noReply} no reply
          </Text>
          {list.map((i) => (
            <View key={i.id} style={styles.guest}>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: i.rsvp?.status === 'yes' ? colors.success : '#BFAFD3' },
                ]}
              >
                <Text style={styles.avatarText}>{(i.name ?? '?')[0]?.toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.body} numberOfLines={1}>
                  {i.name ?? i.phone ?? i.email ?? 'Guest'}
                </Text>
                <Text style={type.muted}>
                  Invited {VIA_LABEL[i.channel ?? ''] ?? ''}
                  {i.rsvp?.plus_one_names?.length
                    ? ` · with ${i.rsvp.plus_one_names.join(', ')}`
                    : ''}
                </Text>
              </View>
              <Text style={[styles.rsvp, i.rsvp?.status === 'yes' && { color: colors.success }]}>
                {i.rsvp ? RSVP_LABEL[i.rsvp.status] : 'No reply'}
              </Text>
            </View>
          ))}
        </>
      )}
    </Section>
  );
}

function SmallButton({
  label,
  onPress,
  outline,
}: {
  label: string;
  onPress: () => void;
  outline?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.small, outline ? styles.smallOutline : styles.smallSolid]}
    >
      <Text style={[styles.smallText, { color: outline ? colors.primary : colors.surface }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.md, gap: space.md, paddingBottom: space.xl },
  headerLink: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  cancelled: { backgroundColor: '#FDECEC', borderRadius: radius.md, padding: space.md },
  cancelledText: { color: colors.danger, fontWeight: '600', textAlign: 'center' },
  coverWrap: { borderRadius: radius.lg, overflow: 'hidden' },
  kicker: { fontSize: 13, opacity: 0.9 },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  when: { fontSize: 16, opacity: 0.9 },
  needed: { color: colors.accent, fontWeight: '600' },
  allSet: { color: colors.success, fontWeight: '600' },
  cat: { gap: space.sm },
  catName: { fontWeight: '700', color: colors.ink, fontSize: 15, marginTop: space.xs },
  dish: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.surface, fontWeight: '700', fontSize: 12 },
  dishText: { flex: 1, gap: 1 },
  dishName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  dishActions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  remove: { color: colors.inkMuted, fontSize: 16, paddingHorizontal: 2 },
  small: { paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill },
  smallSolid: { backgroundColor: colors.primary },
  smallOutline: { borderWidth: 1, borderColor: colors.primary },
  smallText: { fontSize: 13, fontWeight: '700' },
  addLink: { color: colors.primary, fontWeight: '600', paddingVertical: space.xs },
  addRow: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  tally: { color: colors.inkMuted, fontWeight: '600' },
  hostActions: { flexDirection: 'row', gap: space.sm },
  dialog: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.md,
  },
  pickRow: {
    padding: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: space.xs,
  },
  pickRowOn: { borderColor: colors.primary, backgroundColor: '#F1ECF8' },
  guest: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rsvp: { fontSize: 13, fontWeight: '700', color: colors.inkMuted },
  error: { color: colors.danger, padding: space.xs },
});

/** Host picks a guest (and optionally the dish) for an open slot. */
function AssignDialog({
  eventId,
  category,
  busy,
  onClose,
  onAssign,
}: {
  eventId: string;
  category: string;
  busy: boolean;
  onClose: () => void;
  onAssign: (inviteId: string, dish: string) => void;
}) {
  const invites = useInvites(eventId);
  const [pick, setPick] = useState<string | null>(null);
  const [dish, setDish] = useState('');
  const guests = (invites.data ?? []).filter((i) => i.rsvp?.status !== 'no');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <ModalBackdrop>
        <View style={styles.dialog}>
          <Text style={type.heading}>Who should bring this {category.toLowerCase()}?</Text>
          {guests.length === 0 ? (
            <Text style={type.muted}>
              Invite guests first, then you can ask someone to bring a dish.
            </Text>
          ) : (
            <ScrollView style={{ maxHeight: 260 }}>
              {guests.map((g) => (
                <Pressable
                  key={g.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: pick === g.id }}
                  onPress={() => setPick(g.id)}
                  style={[styles.pickRow, pick === g.id && styles.pickRowOn]}
                >
                  <Text style={type.body}>{g.name ?? g.phone ?? g.email ?? 'Guest'}</Text>
                  <Text style={type.muted}>
                    {g.rsvp ? RSVP_LABEL[g.rsvp.status] : 'No reply yet'}
                    {g.user_id ? '' : ' · gets no notification (no app)'}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <TextInput
            style={fieldStyles.input}
            value={dish}
            onChangeText={setDish}
            placeholder="Dish (optional), e.g. Samosas"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Dish to ask for"
            maxLength={80}
          />
          <Button
            title="Ask them"
            disabled={!pick}
            loading={busy}
            onPress={() => pick && onAssign(pick, dish)}
          />
          <Button title="Cancel" variant="outline" onPress={onClose} />
        </View>
      </ModalBackdrop>
    </Modal>
  );
}
