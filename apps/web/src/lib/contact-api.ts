import 'server-only';

import { createHmac } from 'node:crypto';

import { CONTACT_TOPICS, SUPPORT_EMAIL, type ContactInput } from '@dopotluck/shared';
import { createClient } from '@supabase/supabase-js';

function db() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set (see .env.example)');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * A one-way, keyed hash of the sender's network address: enough to limit repeat
 * sending, without storing the address itself.
 */
export function senderKey(ip: string | null): string | null {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!ip || !secret) return null;
  return createHmac('sha256', secret).update(`contact:${ip}`).digest('hex');
}

/** Saves the message first, so it is never lost if email fails. */
export async function saveContactMessage(input: ContactInput, sender: string | null) {
  const { data, error } = await db().rpc('submit_contact', {
    p_name: input.name,
    p_email: input.email,
    p_topic: input.topic,
    p_message: input.message,
    p_sender_key: sender,
  });
  if (error) {
    if (error.message.startsWith('Too many messages')) throw new Error(error.message);
    console.error('[contact] save failed', error.message);
    throw new Error('We couldn’t send your message. Please try again, or email us.');
  }
  return data as string;
}

/**
 * Emails the message to the team through Resend, with Reply-To set to the sender.
 * Skipped (returns false) until RESEND_API_KEY and CONTACT_TO_EMAIL are set. Nothing
 * is ever emailed to the address typed in the form, so the form can't be used to
 * send mail to other people.
 */
export async function emailContactMessage(id: string, input: ContactInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  if (!apiKey || !to) return false;

  const topic = CONTACT_TOPICS.find((t) => t.value === input.topic)?.label ?? input.topic;
  const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 80);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM_EMAIL || `dopotluck website <${SUPPORT_EMAIL}>`,
      to: to.split(',').map((a) => a.trim()),
      reply_to: input.email,
      subject: `[Contact] ${topic}: ${oneLine(input.name)}`,
      text: [
        `From: ${input.name} <${input.email}>`,
        `Topic: ${topic}`,
        '',
        input.message,
        '',
        `-- Message ${id}. Reply to this email to answer ${input.name}.`,
      ].join('\n'),
    }),
    signal: AbortSignal.timeout(8000),
  }).catch((err: Error) => {
    console.error('[contact] email failed', err.message);
    return null;
  });
  if (!res?.ok) {
    if (res) console.error('[contact] email failed', res.status, await res.text().catch(() => ''));
    return false;
  }

  await db().from('contact_messages').update({ emailed_at: new Date().toISOString() }).eq('id', id);
  return true;
}
