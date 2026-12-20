'use client';

import { CONTACT_MESSAGE_MAX, CONTACT_TOPICS } from '@dopotluck/shared';
import { useActionState } from 'react';

import { sendContact, type ContactState } from './actions';

const field = 'rounded-xl border border-line bg-white px-4 py-3';

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(sendContact, {});

  if (state.sent) {
    return (
      <div className="rounded-xl bg-green-50 p-6 text-center" role="status">
        <p className="text-lg font-bold text-green-800">Thanks, your message is on its way.</p>
        <p className="mt-1 text-green-900">We usually reply within two working days.</p>
      </div>
    );
  }

  const v = state.values;
  return (
    // key: re-mount with what they typed after an error (defaultValue only applies once).
    <form key={JSON.stringify(v ?? {})} action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Your name</span>
        <input
          name="name"
          required
          maxLength={80}
          autoComplete="name"
          defaultValue={v?.name}
          className={field}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Your email</span>
        <input
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          defaultValue={v?.email}
          className={field}
          placeholder="So we can reply"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">What is it about?</span>
        <select
          name="topic"
          required
          defaultValue={v?.topic ?? 'help'}
          className={`${field} appearance-auto`}
        >
          {CONTACT_TOPICS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">Message</span>
        <textarea
          name="message"
          required
          minLength={10}
          maxLength={CONTACT_MESSAGE_MAX}
          rows={6}
          defaultValue={v?.message}
          className={field}
          placeholder="Tell us what's going on. For a problem with an event, the event name helps."
        />
      </label>

      {/* Hidden from people; bots that fill it in are ignored. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {state.error ? (
        <p className="rounded-xl bg-red-50 p-3 text-center font-semibold text-red-700" role="alert">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-3 font-semibold text-white transition hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? 'Sending…' : 'Send message'}
      </button>
    </form>
  );
}
