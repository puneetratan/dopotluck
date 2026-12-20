'use server';

import { contactInput } from '@dopotluck/shared';
import { headers } from 'next/headers';

import { emailContactMessage, saveContactMessage, senderKey } from '@/lib/contact-api';

export type ContactState = {
  sent?: boolean;
  error?: string;
  /** What they typed, so a failed send doesn't wipe the form. */
  values?: Record<string, string>;
};

export async function sendContact(_prev: ContactState, data: FormData): Promise<ContactState> {
  const values = {
    name: String(data.get('name') ?? ''),
    email: String(data.get('email') ?? ''),
    topic: String(data.get('topic') ?? ''),
    message: String(data.get('message') ?? ''),
  };

  // A field people can't see: only bots fill it in. Pretend it worked.
  if (String(data.get('website') ?? '') !== '') return { sent: true };

  const input = contactInput.safeParse(values);
  if (!input.success) return { error: input.error.issues[0]?.message, values };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip');

  try {
    const id = await saveContactMessage(input.data, senderKey(ip ?? null));
    await emailContactMessage(id, input.data);
  } catch (err) {
    return { error: (err as Error).message, values };
  }
  return { sent: true };
}
