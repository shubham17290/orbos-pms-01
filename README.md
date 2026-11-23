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

The app needs a Supabase project. Set these variables in `.env.local`
(never committed) for local development, or as build-time environment for
Docker, Vercel, or Netlify:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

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
