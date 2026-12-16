import { z } from 'zod';

import { ADDRESS_VISIBILITY, ALLERGENS, DIET_TAGS, EVENT_TYPES, RSVP_STATUSES } from './enums';

/** Phone number in E.164 form, e.g. +14155550123. */
export const phoneE164 = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{6,14}$/, 'Enter the number with its country code, e.g. +1 415 555 0123');

/** IANA time zone name that this runtime recognises, e.g. America/New_York. */
export const ianaTimeZone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown time zone');

export const menuCategoryInput = z.object({
  name: z.string().trim().min(1).max(40),
  slots: z.number().int().min(0).max(30),
});

/** Extra settings stored in events.party_options (snake_case in the database). */
export const partyOptions = z.object({
  dressCode: z.string().trim().max(80).optional(),
  giftNote: z.string().trim().max(200).optional(),
  allowPlusOnes: z.boolean().default(false),
  showGuestList: z.boolean().default(true),
  byob: z.boolean().optional(),
  countdown: z.boolean().optional(),
  /** Nudge guests with no dish ~3 days before if slots are open (default on). */
  autoNudge: z.boolean().optional(),
});
export type PartyOptions = z.infer<typeof partyOptions>;

export const eventInput = z
  .object({
    type: z.enum(EVENT_TYPES),
    title: z.string().trim().min(1, 'Give your event a name').max(80),
    description: z.string().trim().max(2000).optional(),
    templateId: z.string().optional(),
    themeId: z.string().optional(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }).optional(),
    timezone: ianaTimeZone,
    locationName: z.string().trim().max(120).optional(),
    address: z.string().trim().max(300).optional(),
    /** Set when the address was picked from a suggestion. */
    place: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        city: z.string().max(120).optional(),
        countryCode: z.string().length(2).optional(),
      })
      .optional(),
    addressVisibility: z.enum(ADDRESS_VISIBILITY).default('going'),
    capacity: z.number().int().min(1).max(1000).optional(),
    allowGuestDishes: z.boolean().default(true),
    partyOptions: partyOptions.default({ allowPlusOnes: false, showGuestList: true }),
    menu: z.array(menuCategoryInput).max(12).default([]),
  })
  .refine((e) => !e.endsAt || new Date(e.endsAt) > new Date(e.startsAt), {
    message: 'End time must be after the start time',
    path: ['endsAt'],
  });
export type EventInput = z.infer<typeof eventInput>;

/** What a guest sends from the app or the RSVP website. */
export const rsvpInput = z
  .object({
    status: z.enum(RSVP_STATUSES),
    adults: z.number().int().min(0).max(50).default(1),
    kids: z.number().int().min(0).max(50).default(0),
    plusOneNames: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
    dietaryNote: z.string().trim().max(300).optional(),
    message: z.string().trim().max(500).optional(),
  })
  .refine((r) => r.status === 'no' || r.adults + r.kids > 0, {
    message: 'At least one person must be coming',
    path: ['adults'],
  });
export type RsvpInput = z.infer<typeof rsvpInput>;

/** Web guests also give their name the first time they open a link. */
export const webRsvpInput = z.object({
  token: z.string().regex(/^[0-9a-f]{32}$/, 'Invalid invite link'),
  name: z.string().trim().min(1).max(60).optional(),
  rsvp: rsvpInput,
});
export type WebRsvpInput = z.infer<typeof webRsvpInput>;

/** A dish someone is bringing (fills a slot or adds a new one). */
export const dishInput = z.object({
  name: z.string().trim().min(1, 'What are you bringing?').max(80),
  description: z.string().trim().max(300).optional(),
  serves: z.number().int().min(1).max(500).optional(),
  dietTags: z.array(z.enum(DIET_TAGS.map((t) => t.value))).default([]),
  allergens: z.array(z.enum(ALLERGENS.map((t) => t.value))).default([]),
});
export type DishInput = z.infer<typeof dishInput>;
