# Testing

| Layer | What it covers | Where | Runs in GitHub |
|---|---|---|---|
| Database | Every security rule and database function: events, RSVPs, dishes, invites, nudges, chat, block/report, cover photos, contact form, account deletion | `supabase/tests` (Vitest + PGlite, a real Postgres in memory) | Every pull request |
| Shared logic | Form rules, phone numbers, invite text, dates, photo URLs | `packages/shared/src/*.test.ts` (Vitest) | Every pull request |
| Website end to end | A real browser (desktop and phone sizes) against a production build and the local Supabase stack: RSVP through a group link, address after Going, changing an answer, cancelled events, link preview image, calendar file, not-found links, legal pages, contact form (errors, saving, spam field) | `apps/web/e2e` (Playwright) | Every pull request (`web-e2e` job) |
| App end to end | The development app on an Android emulator against the local stack: sign-in options, create and publish a potluck, claim a dish, group chat, sign out | `apps/mobile/.maestro` (Maestro) | Not yet: run locally before a release |

Type checks, lint and formatting also run on every pull request (`.github/workflows/ci.yml`).

## Running them

```sh
pnpm test                                   # database + shared logic

# Website end to end (needs `supabase start`)
pnpm --filter @dopotluck/web exec playwright install chromium   # once
pnpm --filter @dopotluck/web e2e            # builds the site, serves it on :3100, runs the tests
pnpm --filter @dopotluck/web e2e --ui       # watch them run

# App end to end (needs `supabase start`, an emulator, and Maestro: brew install mobile-dev-inc/tap/maestro)
pnpm --filter @dopotluck/mobile android     # once: install the development build on the emulator
cd apps/mobile && sh scripts/expo.sh local start --dev-client   # Metro against the local stack
pnpm --filter @dopotluck/mobile e2e         # in another terminal
```

Each website test makes its own host, event and invite link through the API and removes them
afterwards, so tests run in parallel and don't depend on seed data. The app tests sign in with
the local test number (415) 212-7777 / 123456, offered only in development builds.

## Still to add
- Unit and component tests for the app (screens, event form, draft saving, notification text)
  and the website's server code, with fakes for Supabase.
- Coverage reports in GitHub.
- The app tests in CI: an Android emulator job, or Maestro on EAS before each store build.
