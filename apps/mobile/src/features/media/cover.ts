import { COVER_BUCKET, COVER_MAX_EDGE, coverImageUrl, coverPath } from '@dopotluck/shared';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { supabase, supabaseUrl } from '@/lib/supabase';

/** A photo picked on this phone and not uploaded yet (file:// or content:// URI). */
export const isLocalImage = (uri: string | null | undefined): boolean =>
  !!uri && /^(file|content|ph|assets-library):/.test(uri);

/** What to show for a cover: a local pick as is, a stored cover as its public URL. */
export function coverSource(cover: string | null | undefined): string | null {
  if (!cover) return null;
  return isLocalImage(cover) ? cover : coverImageUrl(supabaseUrl, cover);
}

/**
 * Lets the host pick a photo, cropped wide (Android shows a crop box; iOS a square-ish one),
 * then shrinks it to at most COVER_MAX_EDGE px as a JPEG. Returns the local file, or null
 * if they backed out. Throws if photo access was refused.
 */
export async function pickCover(): Promise<string | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted && permission.accessPrivileges !== 'limited') {
    throw new Error('Allow photo access in Settings to add a cover photo.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [16, 9],
    quality: 1,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const wide = (asset.width ?? 0) >= (asset.height ?? 0);
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width ?? 0, asset.height ?? 0) > COVER_MAX_EDGE) {
    context.resize(wide ? { width: COVER_MAX_EDGE } : { height: COVER_MAX_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Uploads a picked photo as the event's cover file. Returns its storage path. */
export async function uploadCover(eventId: string, localUri: string): Promise<string> {
  const path = coverPath(eventId, Crypto.randomUUID());
  // fetch() can't read local files reliably on Android; expo-file-system can.
  const bytes = await new File(localUri).arrayBuffer();
  const { error } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return path;
}

/** Removes an old cover file. Best effort: a leftover file is harmless. */
export async function removeCoverFile(path: string | null | undefined) {
  if (!path || /^https:/.test(path) || isLocalImage(path)) return;
  await supabase.storage.from(COVER_BUCKET).remove([path]);
}

/**
 * After saving an event: uploads a newly picked cover, or clears a removed one, and
 * points events.cover_url at it. `before` is the stored cover when the form opened.
 */
export async function syncCover(eventId: string, cover: string | null, before: string | null) {
  if (cover === before) return;
  let next = cover;
  if (cover && isLocalImage(cover)) next = await uploadCover(eventId, cover);
  else if (cover && !/^https:/.test(cover) && !cover.startsWith(`${eventId}/`)) {
    // "Host again": the old event's photo is copied into the new event's folder.
    next = coverPath(eventId, Crypto.randomUUID());
    const { error } = await supabase.storage.from(COVER_BUCKET).copy(cover, next);
    if (error) throw error;
  }
  const { error } = await supabase.from('events').update({ cover_url: next }).eq('id', eventId);
  if (error) {
    if (next && next !== cover) await removeCoverFile(next);
    throw error;
  }
  if (before && before !== next) await removeCoverFile(before);
}
