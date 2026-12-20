/** Storage bucket for hosts' cover photos: files at <event id>/<file>. */
export const COVER_BUCKET = 'event-covers';

/** Longest edge of an uploaded cover, in pixels (resized on the phone before upload). */
export const COVER_MAX_EDGE = 1600;

/**
 * The image URL for events.cover_url, which holds either a path in the cover bucket
 * (photos uploaded in the app) or a full https URL (events brought over from the old app).
 */
export function coverImageUrl(
  supabaseUrl: string,
  cover: string | null | undefined,
): string | null {
  if (!cover) return null;
  if (/^https:\/\//.test(cover)) return cover;
  const base = supabaseUrl.replace(/\/+$/, '');
  const path = cover.split('/').map(encodeURIComponent).join('/');
  return `${base}/storage/v1/object/public/${COVER_BUCKET}/${path}`;
}

/** A new, unguessable file name for an event's cover. */
export function coverPath(eventId: string, random: string, ext: 'jpg' | 'png' | 'webp' = 'jpg') {
  return `${eventId}/${random}.${ext}`;
}

export const CHAT_MAX_LENGTH = 1000;
