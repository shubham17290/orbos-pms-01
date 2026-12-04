# Deployment & monitoring — Orb OS (Phase 12)

## Stack

Next.js 13 (App Router) on **Vercel** · Supabase (Postgres 17 + Auth + RLS)
· Google Gemini (free tier) for the assistant.

## One-time setup

1. **Database** — applied already (migrations 1–11 live on project
   `gymyytopgilmepapfczk`). For a fresh project run
   `backend/supabase/full_setup.sql` in the SQL Editor, then
   `backend/supabase/verify_setup.sql` — all 15 checks must PASS.
2. **Vercel** — Import `shubham17290/orbos-pms-01` (framework auto-detects
   Next.js) and set these **Environment Variables** (all environments):
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://gymyytopgilmepapfczk.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | the project's **anon/publishable** key (public by design) |
   | `AI_PROVIDER` | `gemini` |
   | `AI_API_KEY` | your Gemini key (**server-side only**) |
   | `AI_MODEL` | `gemini-3.5-flash-lite` |
3. **Supabase Auth → URL configuration** — set Site URL to the Vercel
   domain and add it to the redirect allow-list so confirmation/magic links
   work.
4. Deploy → open `/assistant` and send a message to confirm the Gemini
   wiring.

## CI/CD

Every PR runs the vitest suite + typecheck + lint (489→411 tests currently);
merges to `main` trigger a production Vercel build. The E2E suite
(`npm run e2e`) is ready to wire into CI — set `E2E_BASE_URL`,
`E2E_EMAIL`, `E2E_PASSWORD` as CI secrets and run after
`npx playwright install --with-deps`.

## Monitoring

- **Vercel:** deploy status + function logs (Runtime Logs) — watch
  `/api/assistant/chat` for `database_error`/`configuration_error` spikes
  (provider outages / quota exhaustion return honest messages to the user).
- **Supabase:** Dashboard → Reports for DB health and API traffic;
  Logs → Postgres for slow queries; Auth logs for sign-in anomalies.
- **Gemini:** AI Studio usage dashboard for free-tier quota
  (`RESOURCE_EXHAUSTED` errors mean the daily quota is hit — the assistant
  surfaces the provider's message and nothing is faked).

## Troubleshooting

- **Arena/Vercel connector token is `limited`** — it can list resources but
  cannot create projects (`Access denied`). Create the project manually at
  vercel.com/new, or reconnect the connector with full scope.
- **Assistant says "not configured yet"** — one of `AI_PROVIDER`,
  `AI_API_KEY`, `AI_MODEL` is missing in that environment (they must exist
  for production AND preview).
- **Key rotation** — rotate the Gemini key in AI Studio, then update
  `AI_API_KEY` in Vercel and redeploy. The old key was shared in chat and
  must be considered compromised.
