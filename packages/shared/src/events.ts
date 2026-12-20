import type { DishInput, EventInput, PartyOptions } from './schemas';

/** party_options as stored in Postgres (and in templates.party_options). */
export type PartyOptionsRow = {
  dress_code?: string;
  gift_note?: string;
  allow_plus_ones?: boolean;
  show_guest_list?: boolean;
  byob?: boolean;
  countdown?: boolean;
  auto_nudge?: boolean;
};

export function partyOptionsToRow(o: PartyOptions): PartyOptionsRow {
  const row: PartyOptionsRow = {
    allow_plus_ones: o.allowPlusOnes,
    show_guest_list: o.showGuestList,
  };
  if (o.dressCode) row.dress_code = o.dressCode;
  if (o.giftNote) row.gift_note = o.giftNote;
  if (o.byob !== undefined) row.byob = o.byob;
  if (o.countdown !== undefined) row.countdown = o.countdown;
  if (o.autoNudge !== undefined) row.auto_nudge = o.autoNudge;
  return row;
}

export function partyOptionsFromRow(row: PartyOptionsRow | null | undefined): PartyOptions {
  const r = row ?? {};
  return {
    allowPlusOnes: r.allow_plus_ones ?? false,
    showGuestList: r.show_guest_list ?? true,
    ...(r.dress_code ? { dressCode: r.dress_code } : {}),
    ...(r.gift_note ? { giftNote: r.gift_note } : {}),
    ...(r.byob !== undefined ? { byob: r.byob } : {}),
    ...(r.countdown !== undefined ? { countdown: r.countdown } : {}),
    ...(r.auto_nudge !== undefined ? { autoNudge: r.auto_nudge } : {}),
  };
}

/** The JSON that the create_event database function expects. */
export function toCreateEventPayload(e: EventInput, status: 'draft' | 'published' = 'published') {
  return {
    type: e.type,
    status,
    title: e.title,
    description: e.description ?? null,
    template_id: e.templateId ?? null,
    theme_id: e.themeId ?? null,
    starts_at: e.startsAt,
    ends_at: e.endsAt ?? null,
    timezone: e.timezone,
    location_name: e.locationName ?? null,
    address: e.address ?? null,
    lat: e.place?.lat ?? null,
    lng: e.place?.lng ?? null,
    city: e.place?.city ?? null,
    country_code: e.place?.countryCode ?? null,
    address_visibility: e.addressVisibility,
    capacity: e.capacity ?? null,
    allow_guest_dishes: e.allowGuestDishes,
    party_options: partyOptionsToRow(e.partyOptions),
    menu: e.menu.map((c) => ({ name: c.name, slots: c.slots })),
  };
}
export type CreateEventPayload = ReturnType<typeof toCreateEventPayload>;

/**
 * Columns a host can change after publishing (events table update).
 * The map position is only written when a new address was picked, or cleared
 * when the address is removed; otherwise the stored one is kept.
 */
export function toEventUpdate(e: EventInput) {
  const place = e.place
    ? {
        lat: e.place.lat,
        lng: e.place.lng,
        city: e.place.city ?? null,
        country_code: e.place.countryCode ?? null,
      }
    : !e.address
      ? { lat: null, lng: null, city: null, country_code: null }
      : {};
  return {
    title: e.title,
    description: e.description ?? null,
    theme_id: e.themeId ?? null,
    starts_at: e.startsAt,
    ends_at: e.endsAt ?? null,
    location_name: e.locationName ?? null,
    address: e.address ?? null,
    ...place,
    address_visibility: e.addressVisibility,
    allow_guest_dishes: e.allowGuestDishes,
    party_options: partyOptionsToRow(e.partyOptions),
  };
}

/** Columns for a dish (menu_items update or insert). */
export function toDishColumns(d: DishInput) {
  return {
    name: d.name,
    description: d.description ?? null,
    serves: d.serves ?? null,
    diet_tags: d.dietTags,
    allergens: d.allergens,
  };
}

/**
 * A similar dish already on the menu, for the "someone is already bringing…" hint.
 * Matches on any shared word of 4+ letters, ignoring case.
 */
export function findSimilarDish<T extends { name: string | null }>(
  name: string,
  others: T[],
): T | null {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .split(/[^\p{L}]+/u)
        .filter((w) => w.length >= 4),
    );
  const mine = words(name);
  if (mine.size === 0) return null;
  return others.find((o) => o.name && [...words(o.name)].some((w) => mine.has(w))) ?? null;
}
