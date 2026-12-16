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

**Signing in locally:** type `415 212 7777` (the +1 is added for US phones and simulators) and code `123456`. That number is set up in
`supabase/config.jsonc` as a test number, so no SMS is sent. Apple and Google buttons are disabled until
step 4 is done.

## 3. Tests

- `pnpm test` runs the shared validation tests and the **database tests**. The database tests
  apply every migration to a real Postgres (PGlite, in-process) and check the security rules
  from each person's point of view: host, invited guest, stranger, no account.
- Add a test to `supabase/tests/` with every migration that changes access rules.

## 4. Accounts and keys still needed (from you)

| Item | Needed for | Notes |
|---|---|---|
| Supabase project (free tier) | staging/production backend | Create `dopotluck-staging` first; then `supabase link` |
| Apple Developer: Sign in with Apple key + Services ID | Apple sign-in | Same team as the existing app |
| Google Cloud OAuth client IDs (iOS, Android, Web) | Google sign-in | |
| SMS provider for phone codes (Twilio Verify or MessageBird) | phone sign-in in production | Set in the Supabase dashboard, never in git |
| **Old Android upload key** (`dopotluck.jks`) and its passwords | shipping v3 as an update to the existing Play Store app | Upload to EAS credentials, do not commit. If lost, Play Console supports an upload-key reset |
| App Store Connect access for `com.dopotluck.potluck` | shipping v3 as an update on iOS | EAS can manage certificates |
| Old Android `versionCode` | v3's must be higher | Find it in Play Console |
| Firebase Auth export | user migration | `firebase auth:export users.json --format=JSON --project potluck-mobile-app` (keep out of git) |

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
