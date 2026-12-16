# dopotluck: pipeline and releases

Everything runs in GitHub Actions. EAS (Expo's build service) builds and signs the iOS and
Android apps, so no Mac build server is needed.

## What runs when

| When | Workflow | What happens |
|---|---|---|
| Every pull request | `ci.yml` | Format check, typecheck, lint, all tests (database and shared), website build |
| Push to `main` | `deploy.yml` | The same checks, then: database migrations and the `push` function to Supabase → website to Vercel → app JavaScript to testers over the air (preview channel) |
| Push a tag `v3.0.1` | `release.yml` | The same checks → **waits for your approval** → EAS builds signed `.ipa` and `.aab` → sent to TestFlight and Play internal testing → both files attached to a GitHub release |
| By hand: "preview build" | `app-builds.yml` | An installable test build for your own phones (no store) |
| By hand: "hotfix" | `app-builds.yml` | The same checks → **waits for your approval** → current `main`'s JavaScript to store users over the air |

Each deploy step is skipped until its repository variable is set (below), so the workflows are
safe to have in the repo before the accounts exist.

The last step of a store release stays in the stores' own consoles on purpose. Apple's review
form and release notes, and Play's staged rollout, happen there:
- **iOS:** App Store Connect → the TestFlight build → add it to version 3.x → Submit for Review.
- **Android:** Play Console → Internal testing → Promote release → Production (start with a
  10–20% rollout).

## One-time setup

### 1. EAS project
```sh
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest init          # creates the project; prints its ID
```
`init` can't write the ID into `app.config.ts` (it's code, not JSON). Instead set **`EAS_PROJECT_ID`**:
- in GitHub → Settings → Secrets and variables → Actions → **Variables**
- in EAS → Project → Environment variables, for all three environments (builds read the app config on EAS's servers)
- in `apps/mobile/.env.local`, for builds from your Mac

Then on expo.dev create an access token and save it as the GitHub **secret** `EXPO_TOKEN`.

### 2. App settings for each build
In EAS → Environment variables, set these for **preview** and **production** (plain text is
fine; they end up inside the app anyway):

| Variable | Value |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | the project's publishable key |
| `EXPO_PUBLIC_SITE_URL` | `https://dopotluck.com` |
| `EXPO_PUBLIC_GOOGLE_PLACES_KEY` | the Places key, restricted to the app's bundle IDs |

### 3. Keep the old store listings
The new app uses the old IDs (`com.dopotluck.potluck`), so it ships as an update to the
existing listings. For that:
- **Android signing:** upload the old upload key (`dopotluck.jks` with its passwords) with
  `npx eas-cli@latest credentials -p android` → production → Keystore. Don't commit it. If it's
  lost, ask Play Console for an upload-key reset first.
- **Build numbers** must be higher than the old app's. Look them up in Play Console and App Store
  Connect, then set them once (EAS counts up from there on every store build):
  ```sh
  npx eas-cli@latest build:version:set -p android   # enter the old versionCode
  npx eas-cli@latest build:version:set -p ios       # enter the old build number
  ```
- **Store uploads:** add an App Store Connect API key (`credentials -p ios` → App Store Connect
  API Key) and a Google Play service account JSON (`credentials -p android` → Google Service
  Account). Both are kept on EAS, so GitHub only needs `EXPO_TOKEN`.

### 4. Supabase and Vercel
| Name | Kind | From |
|---|---|---|
| `SUPABASE_PROJECT_REF` | variable | Supabase → Project settings (the ID in the project URL) |
| `SUPABASE_ACCESS_TOKEN` | secret | supabase.com → Account → Access tokens |
| `SUPABASE_DB_PASSWORD` | secret | the database password set when the project was made |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | variables | `npx vercel link` in the repo, then `.vercel/project.json` |
| `VERCEL_TOKEN` | secret | vercel.com → Account → Tokens |

In Vercel set the project's root directory to `apps/web` and turn off its own Git deploys
(Settings → Git → Ignored build step: `exit 0`), so only this pipeline deploys, after the database.
The website's own variables (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, …) go in Vercel, as in
[SETUP.md](SETUP.md).

### 5. Approvals
GitHub → Settings → Environments:
- **`store`**: add yourself as a required reviewer. Releases and hotfixes wait here.
- **`production`**: optional reviewer for database and website deploys from `main`.
- **`preview`**: no rules.

## Shipping a release
1. Change `version` in `apps/mobile/app.config.ts` (e.g. `3.0.1`) and merge to `main`.
2. Tag it: `git tag v3.0.1 && git push origin v3.0.1`. The tag must match the version, or the
   release stops before building.
3. Approve the run in GitHub → Actions. The builds take 15–30 minutes.
4. Test from TestFlight and Play internal testing, then send it to everyone from the consoles
   (above).

## Over-the-air updates
Builds check for new JavaScript when they open. An update only reaches builds with the same
native code (`runtimeVersion` is a fingerprint of it), so after adding a native library or
changing a native setting, ship a store release instead. Fixes to screens, text and logic
can go out as a **hotfix** (Actions → App builds → Run workflow → hotfix).

## Building on your Mac
`pnpm ios` and `pnpm android` (in `apps/mobile`) build and install a debug app on the
simulator or emulator. The `ios/` and `android/` folders they create are generated and
git-ignored; change native settings in `app.config.ts` instead.
