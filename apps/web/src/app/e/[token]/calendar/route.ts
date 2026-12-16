import { brand, buildIcs, webRsvpInput } from '@dopotluck/shared';

import { getGuestEvent } from '@/lib/guest-api';

/** "Add to calendar": an .ics file for the event behind this invite link. */
export async function GET(_req: Request, ctx: RouteContext<'/e/[token]/calendar'>) {
  const { token } = await ctx.params;
  if (!webRsvpInput.shape.token.safeParse(token).success)
    return new Response('Not found', { status: 404 });
  const g = await getGuestEvent(token);
  if (!g) return new Response('Not found', { status: 404 });

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${brand.domain}`;
  const ics = buildIcs({
    uid: token,
    title: g.event.title,
    startsAt: g.event.starts_at,
    endsAt: g.event.ends_at,
    location: g.event.address ?? g.event.location_name,
    description: g.event.description,
    url: `${site}/e/${token}`,
  });
  return new Response(ics, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${g.event.title.replace(/[^\w -]/g, '').trim() || 'event'}.ics"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
