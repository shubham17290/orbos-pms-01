# E2E suite (Phase 11)

Runs with `npm run e2e` (Playwright). See `playwright.config.ts`.

- Point `E2E_BASE_URL` at a deployed preview (recommended) or let the config
  start a local dev server.
- Provide `E2E_EMAIL` / `E2E_PASSWORD` for a **test account only** — never
  real user data.
- Sandbox note: Playwright browser binaries cannot be downloaded here
  (egress restricted); run this suite in CI or locally after
  `npx playwright install --with-deps`.
