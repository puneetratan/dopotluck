import {
  brand,
  defaultThemeTokens,
  formatEventWhen,
  motifPath,
  webRsvpInput,
} from '@dopotluck/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import { getGuestAccount, getGuestEvent } from '@/lib/guest-api';

import { RsvpForm } from './rsvp-form';

/**
 * Guest invite page: dopotluck.com/e/<token>. No account and no app needed.
 * All data comes from the guest_event database function via the server.
 */
const tokenOk = (t: string) => webRsvpInput.shape.token.safeParse(t).success;

export async function generateMetadata({ params }: PageProps<'/e/[token]'>): Promise<Metadata> {
  const { token } = await params;
  const g = tokenOk(token) ? await getGuestEvent(token) : null;
  if (!g) return { title: 'Invite not found', robots: { index: false } };
  const when = formatEventWhen(g.event.starts_at, g.event.timezone);
  const title = `You’re invited: ${g.event.title}`;
  const description = `${when}${g.event.location_name ? ` · ${g.event.location_name}` : ''} · RSVP, no app needed`;
  return {
    title,
    description,
    robots: { index: false, follow: false }, // invite links are private
    openGraph: { title, description, siteName: brand.name, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default function InvitePage({ params, searchParams }: PageProps<'/e/[token]'>) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-8 sm:py-12">
      <Suspense fallback={<p className="mt-16 text-ink-muted">Loading your invite…</p>}>
        <Invite params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Invite({
  params,
  searchParams,
}: Pick<PageProps<'/e/[token]'>, 'params' | 'searchParams'>) {
  const { token } = await params;
  const { sent } = await searchParams;
  if (!tokenOk(token)) notFound();

  const [g, account] = await Promise.all([getGuestEvent(token), getGuestAccount(token)]);
  if (!g) notFound();

  // Someone who already answered through the group link gets their own page back
  // (unless that RSVP has since joined their app guest and is gone).
  if (g.invite.is_share_link) {
    const mine = (await cookies()).get(`dp_${token}`)?.value;
    if (mine && tokenOk(mine) && mine !== token && (await getGuestEvent(mine)))
      redirect(`/e/${mine}`);
  }

  const e = g.event;
  const theme = e.theme ?? defaultThemeTokens;
  const when = formatEventWhen(e.starts_at, e.timezone);
  const host = e.host_name || 'Your host';
  const cancelled = e.status === 'cancelled';
  const openSlots = g.menu.reduce((n, c) => n + c.items.filter((i) => i.open).length, 0);
  const mapsQuery = e.address ?? e.location_name;
  const rsvp = g.invite.rsvp;
  // Each environment opens its own app: dopotluck-test on staging, dopotluck in production.
  // Store buttons only for the store app (testers get theirs from TestFlight or a link).
  const scheme = process.env.APP_SCHEME || 'dopotluck';
  const appLink = `${scheme}://e/${token}`;
  const storeApp = scheme === 'dopotluck';

  return (
    <div className="flex w-full max-w-lg flex-col gap-5">
      <section className="overflow-hidden rounded-3xl border border-line bg-white shadow-sm">
        <div
          className={`flex flex-col items-center gap-2 px-6 text-center ${
            e.cover_image ? 'min-h-60 justify-end bg-cover bg-center py-6' : 'py-8'
          }`}
          style={
            e.cover_image
              ? {
                  // A dark wash over the host's photo keeps the white text readable.
                  backgroundImage: `linear-gradient(rgba(20,14,30,0.15), rgba(20,14,30,0.6)), url(${JSON.stringify(e.cover_image)})`,
                  backgroundColor: theme.bg,
                  color: '#fff',
                }
              : { backgroundColor: theme.bg, color: theme.ink }
          }
        >
          {e.cover_image ? null : (
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d={motifPath(theme.motif)}
                stroke={theme.accent}
                strokeWidth={1.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <p className="text-sm opacity-90">
            {host} invited you to {e.type === 'potluck' ? 'a potluck' : 'a party'}
          </p>
          <h1 className="text-3xl font-extrabold">{e.title}</h1>
          <p className="opacity-90">
            {when}
            {e.location_name ? ` · ${e.location_name}` : ''}
          </p>
        </div>

        <div className="flex flex-col gap-3 p-6">
          {cancelled ? (
            <p className="rounded-xl bg-red-50 p-3 text-center font-semibold text-red-700">
              This event was cancelled.
            </p>
          ) : null}
          {e.address ? (
            <p>
              <span className="font-semibold">Address:</span> {e.address}
            </p>
          ) : e.address_hidden ? (
            <p className="text-ink-muted">The address is shared once you RSVP Going.</p>
          ) : null}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
            <a className="text-brand hover:underline" href={`/e/${token}/calendar`}>
              Add to calendar
            </a>
            {mapsQuery ? (
              <a
                className="text-brand hover:underline"
                href={`https://maps.google.com/?q=${encodeURIComponent(mapsQuery)}`}
                target="_blank"
                rel="noreferrer"
              >
                Open in Maps
              </a>
            ) : null}
          </p>
          {e.party_options.dress_code ? (
            <p className="text-ink-muted">Dress code: {e.party_options.dress_code}</p>
          ) : null}
          {e.description ? <p className="whitespace-pre-line">{e.description}</p> : null}
          {g.going > 0 ? <p className="text-sm text-ink-muted">{g.going} going so far</p> : null}
        </div>
      </section>

      {!cancelled ? (
        <section className="rounded-3xl border border-line bg-white p-6 shadow-sm">
          {sent && rsvp ? (
            <div className="mb-4 rounded-xl bg-green-50 p-4 text-center">
              <p className="text-lg font-bold text-green-800">
                {rsvp.status === 'yes'
                  ? 'You’re going! 🎉'
                  : rsvp.status === 'maybe'
                    ? 'Got it, maybe!'
                    : 'Thanks for letting them know.'}
              </p>
              <p className="text-sm text-green-900">
                {host} will see your reply.
                {account?.in_app
                  ? ' It’s in your dopotluck app too.'
                  : account?.email
                    ? ' Sign in to the dopotluck app with your email to see it there.'
                    : ''}
              </p>
            </div>
          ) : null}
          <RsvpForm
            token={token}
            needsName={g.invite.is_share_link}
            allowPlusOnes={!!e.party_options.allow_plus_ones}
            current={rsvp}
            name={g.invite.name}
            email={account?.email ?? null}
            inApp={!!account?.in_app}
          />
        </section>
      ) : null}

      {g.menu.length > 0 ? (
        <section className="rounded-3xl border border-line bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold">
            On the menu
            {openSlots ? ` · ${openSlots} ${openSlots === 1 ? 'slot' : 'slots'} still open` : ''}
          </h2>
          <div className="mt-3 flex flex-col gap-4">
            {g.menu.map((c) => (
              <div key={c.category}>
                <h3 className="font-semibold text-ink-muted">{c.category}</h3>
                <ul className="mt-1 flex flex-col gap-1">
                  {c.items.map((m, i) => (
                    <li key={i} className="flex justify-between gap-3">
                      <span className={m.open ? 'text-ink-muted' : ''}>
                        {m.open ? 'Open slot' : m.name}
                      </span>
                      <span className="text-sm text-ink-muted">{m.open ? '' : m.who}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {!cancelled ? (
        <section className="rounded-3xl border border-line bg-white p-6 shadow-sm">
          <p className="font-semibold">
            {e.type === 'potluck' && openSlots ? 'Want to bring a dish?' : 'Get it in the app'}
          </p>
          <p className="text-sm text-ink-muted">
            {e.type === 'potluck' && openSlots
              ? 'Get the free dopotluck app to claim a slot, see updates and get a reminder.'
              : 'Get the free dopotluck app for updates, the group chat and a reminder.'}{' '}
            Already have it? Open this invite there and your RSVP comes with it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href={appLink}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark"
            >
              Open in the app
            </a>
            {storeApp ? (
              <>
                <a
                  href={brand.appStoreUrl}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold"
                >
                  App Store
                </a>
                <a
                  href={brand.playStoreUrl}
                  className="rounded-xl border border-line px-4 py-2 text-sm font-semibold"
                >
                  Google Play
                </a>
              </>
            ) : null}
          </div>
        </section>
      ) : null}

      <p className="text-center text-sm text-ink-muted">
        Sent with{' '}
        <Link href="/" className="font-semibold text-brand">
          {brand.name}
        </Link>{' '}
        · {brand.tagline}
      </p>
    </div>
  );
}
