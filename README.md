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
  services/               Data access services used by the frontend
  types/                  Domain types (Goal, Task, Habit, etc.)
  constants/              Shared domain constants
  lib/supabase.ts         Supabase client
  supabase/migrations/    Database schema migrations
```

The app is still a single Next.js deployment. `backend/` holds the data layer and
Supabase assets; there is no separate backend server process.

## Commands

Run these from the repository root:

```bash
npm run dev        # Start the Next.js dev server
npm run build      # Production build
npm run start      # Start the production server
npm run lint       # Lint the frontend
npm run typecheck  # Type-check the frontend and backend code
```

Supabase commands should be run from the `backend/` directory:

```bash
cd backend
supabase db push
```
