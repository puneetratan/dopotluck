/**
 * Values shared with Postgres enums and check constraints.
 * supabase/tests/schema.test.ts checks that these match the database.
 */
export const EVENT_TYPES = ['potluck', 'party'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_STATUSES = ['draft', 'published', 'cancelled'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const RSVP_STATUSES = ['yes', 'maybe', 'no'] as const;
export type RsvpStatus = (typeof RSVP_STATUSES)[number];

export const PROVIDER_TYPES = ['guest', 'host', 'vendor'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const ADDRESS_VISIBILITY = ['all', 'going'] as const;
export type AddressVisibility = (typeof ADDRESS_VISIBILITY)[number];

export const INVITE_CHANNELS = [
  'link',
  'sms',
  'email',
  'app',
  'contacts',
  'web',
  'legacy',
] as const;
export type InviteChannel = (typeof INVITE_CHANNELS)[number];

export const ASSIGNMENT_STATES = ['pending', 'accepted', 'declined'] as const;
export type AssignmentState = (typeof ASSIGNMENT_STATES)[number];

export const NOTIFICATION_TYPES = [
  'rsvp_yes',
  'rsvp_maybe',
  'rsvp_no',
  'dish_claimed',
  'dish_assigned',
  'invited',
  'event_updated',
  'event_cancelled',
  'nudge',
  'reminder',
  'post',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
