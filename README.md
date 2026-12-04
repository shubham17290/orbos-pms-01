# Orb OS

Personal management app built with Next.js 13, TypeScript, Tailwind CSS, and Supabase.

## Project structure

```
frontend/                 Next.js application (UI)
  app/                    Routes and pages
  components/             Layout, shared, and shadcn/ui components
  features/               Feature-specific components and helpers
  hooks/                  React hooks
  config/                 Navigation and other UI config
  lib/                    Client-side utilities, dates, and form validation

backend/                  Data layer and backend assets
  services/               Data access services used by the frontend (Supabase-backed)
  services/__tests__/     Vitest unit tests for the services
  types/                  Domain types (Goal, Task, Habit, etc.)
  constants/              Shared domain constants
  lib/supabase.ts         Supabase client
  lib/validation.ts       Zod schemas for every service input
  lib/errors.ts           Typed API errors
  lib/current-user.ts     Signed-in user helpers
  supabase/migrations/    Database schema migrations
```

The app is still a single Next.js deployment. `backend/` holds the data layer and
Supabase assets; there is no separate backend server process. The services query
Supabase directly — see [docs/API.md](docs/API.md) for the full API reference.

## Configuration

The app needs a Supabase project. For local development, copy the template
into the **`frontend/`** folder (Next.js runs from there and only reads env
files from its own directory — a root-level `.env.local` is ignored):

```bash
cp frontend/.env.local.example frontend/.env.local
```

Set these variables there (never committed), or as build-time environment
for Docker, Vercel, or Netlify:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
# Canonical origin used in auth email links. Optional locally; set it in
# production so preview domains never send links to the wrong host.
NEXT_PUBLIC_SITE_URL=https://your-app.example
```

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

Then apply the database schema. Supabase commands should be run from the
`backend/` directory:

```bash
cd backend
supabase db push
```

All data is per-user: every row belongs to the signed-in user who created it,
and row level security enforces that. Anonymous visitors can read and write
nothing — sign-up is the only way in.

## Commands

Run these from the repository root:

```bash
npm run dev        # Start the Next.js dev server
npm run build      # Production build
npm run start      # Start the production server
npm run lint       # Lint the frontend
npm run typecheck  # Type-check the frontend and backend code
npm test           # Run the Vitest unit tests
```
