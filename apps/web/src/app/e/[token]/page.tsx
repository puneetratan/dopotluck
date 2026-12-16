import { webRsvpInput } from '@dopotluck/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

/**
 * Guest invite page: dopotluck.com/e/<token>.
 * Next step (feature work): load the event through the guest-invite Edge Function
 * and render the RSVP form. Guests never query the database directly.
 */
export const metadata: Metadata = {
  title: 'You’re invited',
  robots: { index: false, follow: false }, // invite links are private
};

export default function InvitePage({ params }: PageProps<'/e/[token]'>) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
      <Suspense fallback={<p className="text-ink-muted">Loading your invite…</p>}>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}

async function Invite({ params }: Pick<PageProps<'/e/[token]'>, 'params'>) {
  const { token } = await params;
  const valid = webRsvpInput.shape.token.safeParse(token);
  if (!valid.success) notFound();

  return (
    <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-center">
      <h1 className="text-2xl font-bold text-brand">You&rsquo;re invited!</h1>
      <p className="mt-2 text-ink-muted">
        Event details and RSVP are coming in the next build step.
      </p>
    </div>
  );
}
