import {
  brand,
  defaultThemeTokens,
  formatEventWhen,
  motifPath,
  webRsvpInput,
} from '@dopotluck/shared';
import { ImageResponse } from 'next/og';

import { getGuestEvent } from '@/lib/guest-api';

/**
 * Downloads the cover for the preview as a data URL. Only from our own Supabase storage,
 * at most 5 MB, and any failure just means the preview uses the theme pattern instead.
 */
async function loadPhoto(url: string): Promise<string | null> {
  const storage = process.env.SUPABASE_URL;
  if (!storage || !url.startsWith(`${storage.replace(/\/+$/, '')}/storage/v1/object/public/`)) {
    return null;
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > 5 * 1024 * 1024) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  } catch {
    return null;
  }
}

/** The picture WhatsApp, iMessage and others show for an invite link. */
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Invitation';

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const g = webRsvpInput.shape.token.safeParse(token).success ? await getGuestEvent(token) : null;
  const theme = g?.event.theme ?? defaultThemeTokens;
  const title = g?.event.title ?? 'You’re invited';
  const when = g ? formatEventWhen(g.event.starts_at, g.event.timezone) : '';
  const host = g?.event.host_name;
  const photo = g?.event.cover_image ? await loadPhoto(g.event.cover_image) : null;
  const ink = photo ? '#FFFFFF' : theme.ink;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
        backgroundColor: theme.bg,
        color: ink,
        fontSize: 40,
        position: 'relative',
      }}
    >
      {photo ? (
        // The host's cover photo fills the card, darkened so the text stays readable.
        <img
          src={photo}
          alt=""
          width={size.width}
          height={size.height}
          style={{ position: 'absolute', top: 0, left: 0, objectFit: 'cover' }}
        />
      ) : null}
      {photo ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(20,14,30,0.5)',
          }}
        />
      ) : (
        <svg width="140" height="140" viewBox="0 0 24 24" fill="none">
          <path
            d={motifPath(theme.motif)}
            stroke={theme.accent}
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {host ? <div style={{ opacity: 0.85 }}>{`${host} invited you to`}</div> : null}
      <div style={{ fontSize: 84, fontWeight: 800, textAlign: 'center', padding: '0 60px' }}>
        {title}
      </div>
      {when ? <div style={{ opacity: 0.9 }}>{`${when} · RSVP, no app needed`}</div> : null}
      <div style={{ position: 'absolute', bottom: 36, fontSize: 30, opacity: 0.8 }}>
        {brand.domain}
      </div>
    </div>,
    size,
  );
}
