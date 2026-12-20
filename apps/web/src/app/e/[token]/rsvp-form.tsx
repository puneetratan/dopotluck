'use client';

import { useActionState, useState } from 'react';

import { submitRsvp, type RsvpState } from './actions';

type Props = {
  token: string;
  needsName: boolean;
  allowPlusOnes: boolean;
  current: {
    status: 'yes' | 'maybe' | 'no';
    adults: number;
    kids: number;
    dietary_note: string | null;
  } | null;
  name: string | null;
  /** The email already on this invite, if any. */
  email: string | null;
  /** This RSVP is already in the guest's dopotluck app: no need to ask for an email. */
  inApp: boolean;
};

const OPTIONS = [
  { value: 'yes', label: 'Going' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'no', label: 'Can’t go' },
] as const;

export function RsvpForm({ token, needsName, allowPlusOnes, current, name, email, inApp }: Props) {
  const [state, action, pending] = useActionState<RsvpState, FormData>(submitRsvp, {});
  const [status, setStatus] = useState<'yes' | 'maybe' | 'no'>(current?.status ?? 'yes');
  const [adults, setAdults] = useState(current?.adults || 1);
  const [kids, setKids] = useState(current?.kids ?? 0);
  const coming = status !== 'no';

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="needsName" value={needsName ? '1' : '0'} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="adults" value={adults} />
      <input type="hidden" name="kids" value={kids} />

      <fieldset>
        <legend className="mb-2 font-semibold">Can you make it?</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={status === o.value}
              onClick={() => setStatus(o.value)}
              className={`rounded-xl border px-3 py-3 font-semibold transition ${
                status === o.value
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-white text-ink hover:border-brand'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </fieldset>

      {needsName || !name ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Your name</span>
          <input
            name="name"
            required={needsName}
            maxLength={60}
            autoComplete="name"
            defaultValue={name ?? ''}
            className="rounded-xl border border-line bg-white px-4 py-3"
            placeholder="So the host knows who’s coming"
          />
        </label>
      ) : null}

      {!inApp ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Your email (optional)</span>
          <input
            name="email"
            type="email"
            maxLength={254}
            autoComplete="email"
            inputMode="email"
            defaultValue={email ?? ''}
            className="rounded-xl border border-line bg-white px-4 py-3"
            placeholder="you@example.com"
            aria-describedby="email-hint"
          />
          <span id="email-hint" className="text-sm text-ink-muted">
            Sign in to the dopotluck app with this email to see this event there.
          </span>
        </label>
      ) : null}

      {coming ? (
        <>
          <div className="flex items-center justify-between gap-4">
            <span className="font-semibold">
              How many of you?
              {!allowPlusOnes ? (
                <span className="block text-sm font-normal text-ink-muted">Including you</span>
              ) : null}
            </span>
            <Counter label="Adults" value={adults} min={1} onChange={setAdults} />
          </div>
          {allowPlusOnes && adults > 1 ? (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">Who are you bringing? (optional)</span>
              {Array.from({ length: Math.min(adults - 1, 10) }, (_, i) => (
                <input
                  key={i}
                  name="plusOne"
                  maxLength={60}
                  aria-label={`Name of your +${i + 1}`}
                  placeholder={`Name of your +${i + 1}`}
                  className="rounded-xl border border-line bg-white px-4 py-3"
                />
              ))}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-4">
            <span className="font-semibold">Kids</span>
            <Counter label="Kids" value={kids} min={0} onChange={setKids} />
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Dietary needs or allergies (optional)</span>
            <input
              name="dietaryNote"
              maxLength={300}
              defaultValue={current?.dietary_note ?? ''}
              className="rounded-xl border border-line bg-white px-4 py-3"
              placeholder="e.g. vegetarian, nut allergy"
            />
          </label>
        </>
      ) : null}

      {state.error ? (
        <p role="alert" className="text-center text-sm font-semibold text-red-700">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-3 text-lg font-bold text-white hover:bg-brand-dark disabled:opacity-60"
      >
        {pending ? 'Sending…' : current ? 'Update my RSVP' : 'Send RSVP'}
      </button>
    </form>
  );
}

function Counter({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`Fewer ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="h-9 w-9 rounded-full border border-line bg-white text-lg font-bold text-brand disabled:opacity-40"
      >
        −
      </button>
      <span
        className="w-6 text-center font-semibold"
        aria-live="polite"
        aria-label={`${value} ${label}`}
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={`More ${label.toLowerCase()}`}
        disabled={value >= 50}
        onClick={() => onChange(value + 1)}
        className="h-9 w-9 rounded-full border border-line bg-white text-lg font-bold text-brand disabled:opacity-40"
      >
        +
      </button>
    </div>
  );
}
