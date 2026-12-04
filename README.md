# Orb OS — Personal Management System

**Orb OS (Project 01)** is a personal operating system for planning your life in
one place: goals → milestones → tasks, a planner and calendar, habits and
routines, notes, an activity log, insights computed from your real data, and a
**personal AI assistant** that can propose changes but never saves anything
without your explicit approval.

Built with **Next.js 13 (App Router) · TypeScript · Tailwind CSS · shadcn/ui ·
Supabase (Postgres + Auth + RLS) · Google Gemini**.

> **Live:** [orbos-pms-01.vercel.app](https://orbos-pms-01.vercel.app) ·
> **Spec:** [docs/requirements/project-01-master-spec.md](docs/requirements/project-01-master-spec.md)

---

## ✨ Features

| Module | What it does |
|---|---|
| **Overview (Dashboard)** | Today's tasks, today's schedule (calendar events, clearly separate from task deadlines), habit check-ins with streak chips, goal progress — deliberately focused, not every feature |
| **My Goals** | Goals with statuses (`not_started` · `in_progress` · `on_hold` · `completed` · `cancelled`), categories, target dates, automatic progress from milestones/tasks or manual progress |
| **Milestones** | Standalone overview of every milestone across goals: stats, Pending / Completed / Overdue filters, completion toggles that recalculate goal progress |
| **Planner** | Day, week and **month** views; the day timeline distinguishes **scheduled time** (events) from **task deadlines** |
| **Tasks** | Kanban board, priorities, subtasks, due date/time, goal links, `cancelled` status, and **recurring tasks** (daily / weekly / monthly — completing one spawns the next occurrence; month-end and leap-year safe) |
| **Calendar** | Event CRUD with all-day support and non-blocking **conflict warnings** for overlapping events |
| **Habits & Routines** | Daily, weekly and **custom-weekday** habits with frequency-aware streaks and consistency; routines with ordered steps |
| **Notes** | Markdown notes with tags, categories, pinning, archiving, goal/task links, search, and explicit save with conflict protection |
| **Activity** | Full activity log with server-side **type** and **period** filters (all time / 7 / 30 days) and pagination |
| **Insights** | Analytics computed only from recorded data — every metric has a written definition |
| **AI Assistant** | Chat grounded only in *your* data. Proposed changes (create task/goal/milestone/event, update task) appear as approval cards — **nothing changes until you approve**, and every outcome is recorded. Replies are labelled "AI-generated" |
| **Settings** | Profile, password, email change, account management |

---

## 🚀 Quick start (local)

**Requirements:** Git, Node.js 18 or 20, a Supabase project, and (optionally) a
Gemini API key for the assistant.

```bash
git clone https://github.com/shubham17290/orbos-pms-01.git
cd orbos-pms-01
npm install
cp frontend/.env.local.example frontend/.env.local   # then fill in the values
npm run dev                                          # http://localhost:3000
```

Open **http://localhost:3000/register**, create an account, and you're in.

> ⚠️ The env file **must** live in `frontend/` — `npm run dev` runs Next.js from
> that folder, and Next.js only reads env files from its own directory. A
> root-level `.env.local` is silently ignored ("Supabase is not configured").

### Environment variables

| Variable | Required | Where it's used |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase project URL (public by design) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase anon / publishable key (public by design — row level security is the authorization boundary) |
| `AI_PROVIDER` | for the assistant | `gemini` (free tier), `openai` or `anthropic` |
| `AI_API_KEY` | for the assistant | Provider key — **server-side only**, never sent to the browser |
| `AI_MODEL` | for the assistant | e.g. `gemini-3.5-flash-lite` (default when empty) |
| `NEXT_PUBLIC_SITE_URL` | production | Canonical origin for auth email links, e.g. `https://orbos-pms-01.vercel.app` |
| `AI_BASE_URL` | optional | Override for a self-hosted gateway/proxy |

Without the `AI_*` variables the app works fully; the assistant page shows an
honest "not configured" message instead of fake replies. Get a free Gemini key at
[aistudio.google.com/apikey](https://aistudio.google.com/apikey).

**Never commit real values** — `frontend/.env.local` is git-ignored; only the
`.env.local.example` template is tracked.

---

## 🗄️ Database

14 tables, all owned per user with **row level security** (anonymous visitors
can read and write nothing; sign-up is the only way in). Schema lives in
`backend/supabase/migrations/` (11 migrations).

**Fresh Supabase project:** open the SQL Editor and run, in order:

1. `backend/supabase/full_setup.sql` — creates the full schema (re-runnable)
2. `backend/supabase/verify_setup.sql` — every check must report PASS

> ⚠️ Don't run `supabase db push` against the existing production project: its
> recorded migration history doesn't match the repo's file names (early
> migrations were applied via the setup script), so the CLI would fail or try to
> re-apply migrations. For the same reason, keep **"Deploy to production"** off
> in Supabase's GitHub integration (working directory: `backend`).

---

## ☁️ Deployment (Vercel)

The repo ships a `vercel.json`, so no build settings need changing.

1. [vercel.com/new](https://vercel.com/new) → import `shubham17290/orbos-pms-01` →
   leave **Root Directory** as `./`.
2. Add the environment variables above (you can paste your whole `.env.local`
   into the first Key field).
3. **Deploy**, then add `NEXT_PUBLIC_SITE_URL` with your live URL and
   **Redeploy** (`NEXT_PUBLIC_*` values are inlined at build time).
4. Supabase → **Authentication → URL Configuration**: set **Site URL** to your
   live URL and add `https://<your-domain>/**` and `http://localhost:3000/**`
   to **Redirect URLs**.

Every merge to `main` then deploys automatically. Full guide, monitoring and
troubleshooting: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Docker, Railway,
Render, Fly.io and Netlify also work (any **Node server** host — static hosting
can't run the assistant's server route); see [docker/README.md](docker/README.md).

---

## 🤖 AI Assistant — how it stays safe

- The provider key is read only on the server (`/api/assistant/chat`); the
  route verifies your Supabase session and every data read is RLS-scoped to you.
- The model sees only compact summaries of *your* records — goals, tasks,
  events, habits — and is told to answer only from them.
- Write actions are **proposals**: arguments are validated against the same zod
  schemas as the app's forms, shown in full, and executed only after you click
  **Approve**. Rejections are final; every execution records its real outcome.
- Pluggable providers (Gemini / OpenAI / Anthropic) via `backend/lib/ai/llm-client.ts`.

---

## 📁 Project structure

```
frontend/                   Next.js application (UI)
  app/                      Routes: dashboard, goals, milestones, planner, tasks,
                            calendar, habits, routines, notes, activity, insights,
                            assistant, settings, (auth), api/assistant/chat
  components/               Layout, shared (incl. MarkdownContent) and shadcn/ui
  features/                 Feature components + pure helpers (assistant, calendar,
                            dashboard, goals, insights, milestones, notes, planner, tasks)
  hooks/                    Data hooks (use-planner-data, use-habits, …)
  config/                   Navigation (12 items per spec §4) and UI config
  lib/                      Client utilities, dates, form validation
  .env.local.example        Local environment template

backend/                    Data layer (no separate server process)
  services/                 Supabase-backed services: goals, tasks, events, habits,
                            routines, notes, activity, assistant, auth, account
  lib/ai/                   LLM client (pluggable), read/write tools, orchestrator
  lib/                      Supabase client, zod validation, typed errors,
                            goal progress, task recurrence
  types/ · constants/       Domain types and constants
  supabase/                 migrations/, full_setup.sql, verify_setup.sql

tests/e2e/                  Playwright end-to-end specs
docs/                       Spec, API reference, contracts, reports, security, deployment
scripts/                    Auth-email setup/check, DB integration test runner
```

The frontend imports the backend data layer directly through the `@backend/*`
alias. REST contracts for a future API gateway are documented in
[docs/api-contracts/](docs/api-contracts/) — no HTTP layer is faked.

---

## 🧪 Commands

Run from the repository root:

```bash
npm run dev          # Dev server (http://localhost:3000)
npm run build        # Production build
npm run start        # Serve the production build
npm run lint         # ESLint (frontend)
npm run typecheck    # TypeScript (frontend + backend)
npm test             # Vitest unit/component tests (416 tests)
npm run test:db      # DB integration tests against a throwaway local Postgres (self-bootstraps; needs Python 3)
npm run e2e          # Playwright E2E — run `npx playwright install --with-deps` first;
                     # set E2E_EMAIL / E2E_PASSWORD (test account) and optionally E2E_BASE_URL
```

---

## 📧 Email & authentication setup

### Email authentication (confirmation, reset, email change)

Supabase's built-in mailer is for testing only: it **only delivers to
addresses on the project's team** and allows **2 emails per hour for the whole
project**. Real users need custom SMTP:

1. Create an SMTP account with a provider (Resend, SendGrid, Postmark, AWS SES,
   Brevo, …) and verify the sending domain.
2. Configure it in Supabase: **Authentication → Emails → SMTP Settings**, or
   from this repo with one command:

   ```bash
   SUPABASE_ACCESS_TOKEN=... \
   SUPABASE_PROJECT_REF=... \
   SMTP_HOST=smtp.resend.com SMTP_PORT=465 SMTP_USER=resend SMTP_PASS=... \
   SMTP_ADMIN_EMAIL=no-reply@auth.example.com SMTP_SENDER_NAME="Orb OS" \
   SITE_URL=https://your-app.example \
   AUTH_REDIRECT_URLS=https://your-app.example/login,https://your-app.example/reset-password,https://your-app.example/settings \
   npm run configure:auth-email
   ```

   Use `DRY_RUN=1` first to inspect the request. The script never prints the
   SMTP password or access token. Verify the result with:

   ```bash
   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... npm run check:auth-email
   ```

3. Add the same redirect URLs under **Authentication → URL Configuration**.
   Include `http://localhost:3000/login`, `/reset-password`, and `/settings`
   for local development.

The app explains both built-in-mailer failures (`email rate limit exceeded`
and `Email address not authorized`) in plain language and offers a resend
action.

### Reliable email links (optional but recommended)

Supabase's default `{{ .ConfirmationURL }}` is consumed when an email app
pre-opens the link (Outlook Safe Links and similar scanners), and PKCE `?code=`
links only work in the browser that started the flow. The app also accepts
`token_hash` links, which are verified inside the page and work on any device:

- **Confirm signup:** `{{ .SiteURL }}/login?token_hash={{ .TokenHash }}&type=signup`
- **Reset password:** `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery`
- **Change email:** `{{ .SiteURL }}/settings?email_changed=1&token_hash={{ .TokenHash }}&type=email_change`

Paste those into **Authentication → Emails → Templates** in the Supabase
dashboard. Keep `NEXT_PUBLIC_SITE_URL` and the Site URL setting pointed at the
same host.

### Email auth troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No email arrives at all | Built-in mailer only sends to project-team addresses | Add the address to the Supabase team, or configure custom SMTP |
| "email rate limit exceeded" | Built-in mailer allows 2 emails/hour per project | Wait, then configure custom SMTP |
| "Email address not authorized" | Recipient is not on the project team | Configure custom SMTP |
| Link says expired on first click | Email scanner pre-opened the single-use link | Switch templates to `token_hash` links |
| Link opens `localhost` in production | Site URL / redirect allowlist points at localhost | Set `NEXT_PUBLIC_SITE_URL`, Site URL, and redirect URLs to the deployed origin |
| Link works on one device only | PKCE `?code=` link opened in another browser | Switch templates to `token_hash` links |
| "Account already exists" on sign-up | The email is registered | Sign in or use Forgot password |

---

## 🔐 Security

- Row level security on all 14 tables; `anon` grants revoked; verified by
  `verify_setup.sql`.
- No secrets in the repo; the AI key never uses the `NEXT_PUBLIC_` prefix.
- Every service input is validated with zod; AI proposals pass the same schemas.
- Full review and follow-ups (rate limiting, CSP, MFA):
  [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md).

If an API key is ever pasted somewhere public (chat, issue, commit), **rotate
it** at the provider and update your env vars.

---

## 📚 Documentation

| Document | Contents |
|---|---|
| [Master spec](docs/requirements/project-01-master-spec.md) | Product requirements, modules, phases, Definition of Done |
| [API reference](docs/API.md) | Every service function, inputs, errors |
| [API contracts](docs/api-contracts/) | REST contracts (notes, events) for a future gateway |
| [Deployment](docs/DEPLOYMENT.md) | Vercel + Supabase setup, monitoring, troubleshooting |
| [Security review](docs/SECURITY-REVIEW.md) | Findings, accepted risks, follow-ups |
| [Development reports](docs/development-reports/) | Per-phase completion reports |
| [Architecture](docs/architecture.md) | System design notes |

---

## 📌 Status

All 11 spec modules are implemented and merged to `main` with 416 passing
tests, a clean typecheck and lint, and 11 database migrations applied.

Known follow-ups:

- E2E suite is written but must be run in CI/locally (browser binaries required).
- No GitHub Actions CI workflow yet — run `npm test`, `npm run typecheck` and
  `npm run lint` before merging.
- Planned polish: milestone description/priority, time blocking, notes in the
  assistant's context, rate limiting on the chat route, event reminders.

Orb OS 02–06 integrations are designed for but intentionally not part of this
first release.
