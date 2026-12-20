# dopotluck: setup

## 1. Tools

| Tool | Why | Install |
|---|---|---|
| Node 22+ | everything | already installed |
| pnpm 10 | workspace installs | `npm i -g pnpm@10` (or run `npx pnpm@10 …`) |
| Docker Desktop (or OrbStack) | local Supabase (`supabase start`) | docker.com |
| Xcode and/or Android Studio | simulators | App Store / developer.android.com |
| EAS CLI | builds and over-the-air updates | `npx eas-cli@latest login` |

The Supabase CLI comes with the repo (`supabase/` dev dependency), so no global install is needed.

## 2. Run everything locally

```sh
pnpm install
pnpm --filter @dopotluck/supabase start     # Postgres, Auth, Realtime, Storage in Docker
pnpm --filter @dopotluck/supabase reset     # apply migrations + seed templates and themes
```

`supabase start` prints the API URL and anon key. Put them in:

- `apps/mobile/.env.local` (copy `.env.example`)
- `apps/web/.env.local` (copy `.env.example`)

Then:

```sh
pnpm --filter @dopotluck/mobile start       # press i or a
pnpm --filter @dopotluck/web dev            # http://localhost:3000
```

**Signing in locally:** tap **Continue with phone number**, type `415 212 7777` (the +1 is added for US phones and simulators) and code `123456`. That number is set up in
`supabase/config.jsonc` as a test number, so no SMS is sent. Apple and Google buttons are disabled until
step 4 is done.

### Staging (Supabase cloud)
`dopotluck-staging` (https://vmyzoiqhrvekkuirbkbc.supabase.co, US East, free plan) has every
migration, the themes and templates, phone sign-in with the same test number (valid until
2027-06-30; real texts need Twilio), Apple sign-in for both app IDs, email sign-up off, and
redirects for `dopotluck://`, `dopotluck-dev://` and `exp://`.

Google sign-in uses the web OAuth client "dopotluck v3 (Supabase staging)" in the old app's Google
Cloud project `potluck-mobile-app` (owned by the puneetsiet Google account), with redirect URI
`https://vmyzoiqhrvekkuirbkbc.supabase.co/auth/v1/callback`. Production needs its own
callback added to that client (or a second client). The consent screen's branding (name
"DoPotluckDev", Firebase links) is shared with the old app and not yet updated.

The RSVP website for staging is the Vercel project `dopotluck-staging`
(https://dopotluck-staging.vercel.app), deployed by hand with the Vercel CLI from the repo root.

- App: copy `apps/mobile/env/staging.env.example` to `env/staging.env`, then
  `pnpm --filter @dopotluck/mobile start:staging`.
- Database password and project ref: `supabase/.env.staging.local` (git-ignored; keep a copy in a
  password manager). Apply new migrations with
  `supabase db push --remote "postgresql://postgres:<password>@db.<ref>.supabase.co:5432/postgres"`
  until the pipeline does it (docs/RELEASING.md).

### On your own phone
The development app ("dopotluck (dev)", `com.dopotluck.potluck.dev`) installs next to the store
app. With the phone plugged in and on the same Wi-Fi as the Mac:

```sh
cd apps/mobile
pnpm ios:device              # or android:device; add "staging" to use the cloud project,
                             # then a device name if an emulator is also running
```

- **iPhone, once:** trust the Mac, turn on Settings → Privacy & Security → Developer Mode, and add
  the Apple developer account that owns dopotluck in Xcode → Settings → Accounts. If the app won't
  open, trust the developer in Settings → General → VPN & Device Management.
- **Android, once:** tap Settings → About phone → Build number 7 times, then turn on Developer
  options → USB debugging and allow the Mac.
- `127.0.0.1` and `localhost` in `.env.local` are swapped for the Mac's Wi-Fi address in
  development (`src/lib/dev-host.ts`), so local Supabase and the RSVP site work from the phone.
  Allow incoming connections if macOS asks.
- Each run regenerates `ios/`/`android/` for the development app. `pnpm ios` / `pnpm android`
  afterwards also build it; `npx expo prebuild --clean` goes back to the store app's ID.

## 3. Tests

- `pnpm test` runs the shared validation tests and the **database tests**. The database tests
  apply every migration to a real Postgres (PGlite, in-process) and check the security rules
  from each person's point of view: host, invited guest, stranger, no account.
- Add a test to `supabase/tests/` with every migration that changes access rules.

## 4. Accounts and keys still needed (from you)

Everything below is built and waiting for the account or key. Until then the app falls back
gracefully (for example, the Google button says sign-in isn't switched on yet).

| Item | Turns on | Where it goes |
|---|---|---|
| Supabase project (free tier, then Pro) | staging/production backend | Create `dopotluck-staging`, then `supabase link` and `supabase db push` |
| SMS provider (Twilio Verify or MessageBird) | phone sign-in in production | Supabase dashboard → Auth → Phone. Never in git |
| **Apple:** Sign in with Apple enabled for `com.dopotluck.potluck` | Apple sign-in | Supabase → Auth → Apple → client IDs `com.dopotluck.potluck` (add `host.exp.Exponent` to test in Expo Go). Native sign-in needs no secret |
| **Google:** OAuth client (type "Web") | Google sign-in | Google Cloud → Credentials; redirect URI `https://<project>.supabase.co/auth/v1/callback`; client ID + secret into Supabase → Auth → Google. Add `dopotluck://**` to Auth → URL configuration |
| **EAS project** (`npx eas-cli init`) | push notifications, store builds, over-the-air updates | See [RELEASING.md](RELEASING.md) for every key the pipeline needs. Push needs a real device |
| **Push schedule** | sending pushes every minute | Run once in the SQL editor (below) |
| **Google Places API (New) key** | address suggestions | `EXPO_PUBLIC_GOOGLE_PLACES_KEY`; restrict the key to the app's bundle IDs |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | the RSVP website | Vercel environment variables (server only, never `NEXT_PUBLIC_`) |
| `APPLE_TEAM_ID`, `ANDROID_CERT_SHA256` | dopotluck.com/e/… links opening the app | Vercel environment variables |
| Email service (Resend or Postmark) | invites and updates emailed **from dopotluck** | Not built yet; today email invites open the host's own Mail app |
| **Old Android upload key** (`dopotluck.jks`) and its passwords | shipping v3 as an update to the existing Play Store app | Upload to EAS credentials, do not commit. If lost, Play Console supports an upload-key reset |
| App Store Connect access for `com.dopotluck.potluck` | shipping v3 as an update on iOS | EAS can manage certificates |
| Old Android `versionCode` | v3's must be higher | Find it in Play Console |
| App Store app ID | "App Store" button on the RSVP page | Replace the search link in `packages/shared/src/brand.ts` |
| Firebase Auth export | user migration | `firebase auth:export users.json --format=JSON --project potluck-mobile-app` (keep out of git) |

### Push schedule (once per Supabase project)
Day-before reminders are queued hourly by the migrations (pg_cron). Sending pushes is the `push`
Edge Function; deploy it with `supabase functions deploy push`, then run in the SQL editor:

```sql
select vault.create_secret('<service role key>', 'service_role_key');
select cron.schedule('dopotluck-push', '* * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
  );
$$);
```

Locally: `pnpm --filter @dopotluck/supabase exec supabase functions serve`, then
`curl -X POST http://127.0.0.1:54321/functions/v1/push -H "Authorization: Bearer <service role key>"`.

### Same store listing as the old app
`apps/mobile/app.config.ts` uses the old bundle ID **`com.dopotluck.potluck`**, so the new app ships as
**version 3.0.0 of the existing listing**: current users get it as an update, and ratings carry over.
Development builds (`APP_VARIANT=development`) use `com.dopotluck.potluck.dev`, so both can be installed
side by side.

## 5. Repo conventions

- Database changes: `supabase migration new <name>`, never edit a migration that has shipped.
- Enum values live in `packages/shared/src/enums.ts`; a database test fails if they drift from Postgres.
- Brand colours live in `packages/shared/src/brand.ts` (the website mirrors them in `globals.css`).
- Secrets and old-app data exports are git-ignored; keep it that way.
