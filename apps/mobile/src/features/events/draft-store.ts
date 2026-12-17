import {
  eventInput,
  partyOptionsFromRow,
  suggestStart,
  type EventInput,
  type EventType,
  type PartyOptions,
  type PartyOptionsRow,
  type Template,
} from '@dopotluck/shared';
import { getCalendars } from 'expo-localization';
import { create } from 'zustand';

/** The event being created. Lives in memory while moving between the form and the preview. */
export type Draft = {
  type: EventType;
  templateId?: string;
  templateName?: string;
  themeId?: string;
  title: string;
  description: string;
  start: Date;
  locationName: string;
  address: string;
  addressGoingOnly: boolean;
  allowGuestDishes: boolean;
  partyOptions: PartyOptions;
  menu: { name: string; slots: number }[];
  /** Set by "Host again": after publishing, offer to re-invite this event's guests. */
  copyGuestsFrom?: { eventId: string; title: string };
  /** Map position from an address suggestion. */
  place?: { lat: number; lng: number; city?: string; countryCode?: string };
  /** Cover photo: a photo picked on this phone (not uploaded yet), the stored cover, or none. */
  cover: string | null;
};

export const deviceTimeZone = () =>
  getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

const BLANK_MENU = [
  { name: 'Appetizers', slots: 2 },
  { name: 'Mains', slots: 3 },
  { name: 'Desserts', slots: 2 },
];

export function draftFromTemplate(t: Template, now = new Date()): Draft {
  return {
    type: t.event_type,
    templateId: t.id,
    templateName: t.name,
    themeId: t.theme_id ?? undefined,
    title: t.name,
    description: t.description ?? '',
    start: suggestStart(now, t.default_time),
    locationName: '',
    address: '',
    addressGoingOnly: true,
    allowGuestDishes: true,
    partyOptions: partyOptionsFromRow(t.party_options),
    menu: t.menu.map((c) => ({ ...c })),
    cover: null,
  };
}

export function blankDraft(type: EventType = 'potluck', now = new Date()): Draft {
  return {
    type,
    themeId: 'classic',
    title: '',
    description: '',
    start: suggestStart(now, '18:00'),
    locationName: '',
    address: '',
    addressGoingOnly: true,
    allowGuestDishes: true,
    partyOptions: { allowPlusOnes: type === 'party', showGuestList: true },
    menu: type === 'potluck' ? BLANK_MENU.map((c) => ({ ...c })) : [],
    cover: null,
  };
}

/** Validates the draft. Returns the event, or field errors keyed by field name. */
export function validateDraft(
  d: Draft,
  timezone: string = deviceTimeZone(),
): { ok: true; event: EventInput } | { ok: false; errors: Record<string, string> } {
  const r = eventInput.safeParse({
    type: d.type,
    title: d.title,
    description: d.description.trim() || undefined,
    templateId: d.templateId,
    themeId: d.themeId,
    startsAt: d.start.toISOString(),
    timezone,
    locationName: d.locationName.trim() || undefined,
    address: d.address.trim() || undefined,
    place: d.address.trim() ? d.place : undefined,
    addressVisibility: d.addressGoingOnly ? 'going' : 'all',
    allowGuestDishes: d.allowGuestDishes,
    partyOptions: { ...d.partyOptions, dressCode: d.partyOptions.dressCode?.trim() || undefined },
    menu: d.menu,
  });
  if (r.success) {
    if (r.data.startsAt && new Date(r.data.startsAt) < new Date()) {
      return { ok: false, errors: { startsAt: 'Pick a time in the future' } };
    }
    return { ok: true, event: r.data };
  }
  const errors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Loads a published event into the form for editing. */
export function draftFromEvent(
  e: {
    type: EventType;
    template_id?: string | null;
    theme_id: string | null;
    title: string;
    description: string | null;
    starts_at: string;
    location_name: string | null;
    address_visibility: 'all' | 'going';
    allow_guest_dishes: boolean;
    party_options: PartyOptionsRow;
    cover_url?: string | null;
  },
  address: string | null,
): Draft {
  return {
    type: e.type,
    themeId: e.theme_id ?? undefined,
    title: e.title,
    description: e.description ?? '',
    start: new Date(e.starts_at),
    locationName: e.location_name ?? '',
    address: address ?? '',
    addressGoingOnly: e.address_visibility === 'going',
    allowGuestDishes: e.allow_guest_dishes,
    partyOptions: partyOptionsFromRow(e.party_options),
    menu: [],
    cover: e.cover_url ?? null,
  };
}

/** Drops errors for fields the user just changed. */
export function clearTouched(errors: Record<string, string>, patch: Partial<Draft>) {
  const touched = Object.keys(patch).map((k) => (k === 'start' ? 'startsAt' : k));
  if (!touched.some((k) => errors[k])) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([k]) => !touched.includes(k)));
}

type DraftState = {
  draft: Draft | null;
  start: (d: Draft) => void;
  update: (patch: Partial<Draft>) => void;
  clear: () => void;
};

export const useDraft = create<DraftState>((set) => ({
  draft: null,
  start: (draft) => set({ draft }),
  update: (patch) => set((s) => (s.draft ? { draft: { ...s.draft, ...patch } } : s)),
  clear: () => set({ draft: null }),
}));
