import { execSync } from 'node:child_process';
import { join } from 'node:path';

import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests for the RSVP website: a production build of the site, run against the
 * local Supabase stack (`supabase start`). Each test makes its own host, event and invite
 * link through the API, so tests don't depend on each other or on seed data.
 *
 *   pnpm --filter @dopotluck/web e2e          # build, start on :3100, run headless
 *   pnpm --filter @dopotluck/web e2e --ui     # watch it in Playwright's UI
 */
const PORT = 3100;
const repoRoot = join(__dirname, '..', '..');

/** Local Supabase URL and keys: from the environment (CI) or `supabase status`. */
function localSupabase() {
  if (process.env.E2E_SUPABASE_URL) return;
  const out = execSync('pnpm --filter @dopotluck/supabase exec supabase status -o json', {
    cwd: repoRoot,
    stdio: 'pipe',
  }).toString();
  const s = JSON.parse(out.slice(out.indexOf('{'))) as Record<string, string>;
  process.env.E2E_SUPABASE_URL = s.API_URL;
  process.env.E2E_SUPABASE_SECRET_KEY = s.SECRET_KEY;
  process.env.E2E_SUPABASE_PUBLISHABLE_KEY = s.PUBLISHABLE_KEY;
}
localSupabase();

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // Most guests open invites on their phone (from WhatsApp, Messages, email).
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `next build && next start --port ${PORT}`,
    url: `http://localhost:${PORT}/privacy`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      SUPABASE_URL: process.env.E2E_SUPABASE_URL!,
      SUPABASE_SECRET_KEY: process.env.E2E_SUPABASE_SECRET_KEY!,
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      // Never email real people from tests.
      RESEND_API_KEY: '',
    },
  },
});
