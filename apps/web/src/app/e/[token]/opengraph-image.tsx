import {
  brand,
  defaultThemeTokens,
  formatEventWhen,
  motifPath,
  webRsvpInput,
} from '@dopotluck/shared';
import { ImageResponse } from 'next/og';

import { getGuestEvent } from '@/lib/guest-api';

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
        color: theme.ink,
        fontSize: 40,
      }}
    >
      <svg width="140" height="140" viewBox="0 0 24 24" fill="none">
        <path
          d={motifPath(theme.motif)}
          stroke={theme.accent}
          strokeWidth={1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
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
