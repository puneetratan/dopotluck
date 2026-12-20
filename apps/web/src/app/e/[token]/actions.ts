'use server';

import { rsvpInput } from '@dopotluck/shared';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';

import { sendGuestRsvp } from '@/lib/guest-api';

export type RsvpState = { error?: string };

const form = z.object({
  token: z.string().regex(/^[0-9a-f]{32}$/),
  needsName: z.enum(['0', '1']),
  name: z.string().trim().max(60).optional(),
  email: z.email('Please check your email address.').max(254).toLowerCase().optional(),
});

/** Saves the RSVP; share-link guests are sent to their own personal link. */
export async function submitRsvp(_prev: RsvpState, data: FormData): Promise<RsvpState> {
  const meta = form.safeParse({
    token: data.get('token'),
    needsName: data.get('needsName'),
    name: data.get('name') || undefined,
    email: String(data.get('email') ?? '').trim() || undefined,
  });
  if (!meta.success) {
    const emailIssue = meta.error.issues.find((i) => i.path[0] === 'email');
    return {
      error: emailIssue?.message ?? 'This invite link looks broken. Ask the host for a new one.',
    };
  }
  if (meta.data.needsName === '1' && !meta.data.name)
    return { error: 'Please tell the host your name.' };

  const status = data.get('status');
  const rsvp = rsvpInput.safeParse({
    status,
    adults: status === 'no' ? 0 : Number(data.get('adults') ?? 1),
    kids: status === 'no' ? 0 : Number(data.get('kids') ?? 0),
    dietaryNote: (data.get('dietaryNote') as string | null)?.trim() || undefined,
    plusOneNames: data
      .getAll('plusOne')
      .map((v) => String(v).trim())
      .filter(Boolean),
  });
  if (!rsvp.success) return { error: rsvp.error.issues[0]?.message ?? 'Check your answer.' };

  let personal: string;
  try {
    const res = await sendGuestRsvp({
      token: meta.data.token,
      name: meta.data.name,
      status: rsvp.data.status,
      adults: rsvp.data.adults,
      kids: rsvp.data.kids,
      dietaryNote: rsvp.data.dietaryNote,
      plusOneNames: rsvp.data.plusOneNames,
      email: meta.data.email,
    });
    personal = res.token;
  } catch (err) {
    return { error: (err as Error).message };
  }

  if (personal !== meta.data.token) {
    // Remember them, so reopening the group link shows their own RSVP.
    (await cookies()).set(`dp_${meta.data.token}`, personal, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  redirect(`/e/${personal}?sent=1`);
}
