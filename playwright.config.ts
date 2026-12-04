import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E suite (Phase 11, spec §14 and §16: registration/login,
 * goal → milestone → task creation, completion, planner, habits, notes,
 * AI-assisted operations).
 *
 * The suite runs against a REAL deployment (CI or a local `npm run dev`)
 * pointed at the live Supabase project via the same env vars as production.
 * NOTE (honest limitation): the sandbox cannot download browser binaries
 * (egress is restricted to the npm registry), so these specs are verified
 * in CI / locally with `npx playwright install --with-deps && npx playwright
 * test` — they are NOT covered by the vitest suite, and no PASS is claimed
 * here for them.
 */

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  // Start a dev server automatically for local runs; in CI, set
  // E2E_BASE_URL to an already-deployed preview instead.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
