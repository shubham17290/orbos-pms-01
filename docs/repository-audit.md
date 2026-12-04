# Repository Audit — Orb OS Personal Management System

Phase 00 deliverable · audit date 2026-12-04 · branch `arena/71c4e71a-orbos01`
base `24ef7c3` (main, PR #16 merge). Read-only audit; no product code changed.

## 1. What the repository already is

A **working, deployed-target personal management app**: Next.js 13 App Router +
TypeScript + Tailwind + shadcn/ui frontend, with a TypeScript **service data
layer** in `backend/` that talks directly to **Supabase** (Postgres + Auth)
from the client. No separate backend server process.

Key structural fact: the frontend imports the backend via the `@backend/*`
path alias (`frontend/tsconfig.json` + `experimental.externalDir` in
`frontend/next.config.js`), so UI and data layer are one TypeScript codebase.

## 2. Stack vs. spec recommendation

| Layer | Spec suggests | Repo reality | Assessment |
|---|---|---|---|
| Frontend | Next.js, React, TS, Tailwind, shadcn/ui | Exactly that (Next 13.5, React 18, TS 5.2, Tailwind 3.3, Radix/shadcn) | ✅ Match |
| Backend | NestJS REST modular monolith | TS service modules (`backend/services/*`) called in-process | ⚠️ Deviation — see architecture doc |
| Database | PostgreSQL + Prisma | PostgreSQL (Supabase) + hand-written SQL migrations | ⚠️ Deviation (same Postgres, different ORM/migration tooling) |
| Auth | Central Orb OS identity service | Supabase Auth (email/password, confirmation, reset, email change; `token_hash` links) | ⚠️ Deviation; Supabase Auth is integration-ready but not the future central service |
| AI | LLM API + orchestration + tool calling | Not present | 🚫 Gap (spec Phase 10) |
| Testing | Vitest/Jest, Playwright | Vitest — 37 files / 274 tests; no Playwright | ⚠️ Partial |
| Infra | Git, GitHub, Docker, env config, cloud | All present: GitHub, multi-stage Dockerfile (non-root, alpine), `vercel.json`, `netlify.toml`, `.env` conventions | ✅ Match |

## 3. Module coverage map (spec §3 → repo)

| Spec module | Repo state | Files |
|---|---|---|
| 01 Dashboard | ✅ Substantially built: stats, today's tasks, goal progress, habit check-ins, weekly activity chart, quick add, skeletons, stale-while-revalidate | `frontend/app/dashboard/page.tsx`, `frontend/features/dashboard/` |
| 02 Goals | ✅ Built: CRUD, categories (6 of spec's 10), priorities, statuses (3 of spec's 5), dates, progress (derived + `manual_progress` fallback), detail page | `backend/services/goals.service.ts`, `frontend/app/goals/` |
| 03 Milestones | ✅ Built inside goal detail (ordered, completion, due dates); ⚠️ no standalone Milestones nav item, no milestone priority/description, no timeline view | `backend/services/goals.service.ts`, `frontend/app/goals/[id]/` |
| 04 Tasks | ✅ Built: CRUD, statuses (3 of 4 — no `cancelled`), priorities (low/medium/high/urgent ≈ spec), due date+time, subtasks, goal link, search/filter/sort; ⚠️ no recurring tasks, no bulk actions, no milestone link, no task history view | `backend/services/tasks.service.ts`, `frontend/app/tasks/` |
| 05 Planner | ✅ Week planner exists (stepping, day columns); ⚠️ no daily/monthly planner, no time blocks, no conflict detection | `frontend/app/planner/`, `backend/types/planner.ts` |
| 06 Calendar | ⚠️ Partial: month grid with task/goal dots (`calendar-dots`, `calendar-goals` tests); 🚫 no standalone events (no `calendar_events` table) | `frontend/app/calendar/` |
| 07 Habits & Routines | ✅ Built: habits CRUD, daily/weekly + target days, entries (batched loads), streaks (`backend/services/streaks.ts`), heatmap; routines CRUD with activities (transactional); ⚠️ no custom frequency, no habit statistics page | `backend/services/habits.service.ts`, `routines.service.ts`, `frontend/app/habits/`, `routines/` |
| 08 Notes | 🚫 Missing entirely (no table, service, page) | — |
| 09 Activity History | ✅ Built: owner-scoped log, pagination, best-effort logging from services | `backend/services/activity.service.ts`, `frontend/app/activity/` |
| 10 Insights/Analytics | ⚠️ Partial: dashboard stats only; 🚫 no dedicated Insights page, no defined metric calculations, no trends/comparisons | `frontend/features/dashboard/utils/dashboard-stats.ts` |
| 11 AI Assistant | 🚫 Missing entirely | — |
| Notifications | ⚠️ UI shell exists (`notifications-menu.tsx`); 🚫 no `notifications` table/service | `frontend/components/layout/` |
| Global search | ✅ `search-dialog.tsx` | `frontend/components/layout/` |

## 4. Data model (Supabase `public` schema, 9 tables, all RLS owner-scoped)

`goals` · `goal_milestones` · `tasks` · `profiles` · `habits` ·
`habit_entries` · `routines` · `routine_activities` · `activity_logs`

- 5 migrations in `backend/supabase/migrations/` (core → user scoping →
  habits/routines/activity/profiles → drop avatar → manual progress).
- `full_setup.sql` / `verify_setup.sql`: one-shot setup + 11-check verifier.
- 36 owner policies; `anon` has no grants; FKs to `auth.users`; uniqueness
  guard on `habit_entries`.
- Missing vs spec: `calendar_events`, `notes` (+ tags), `notifications`,
  `ai_conversations`, `ai_messages`; goal/task status taxonomy is narrower
  than spec; no recurrence fields on tasks; no milestone priority/description.

## 5. Quality gates observed

- `npm run typecheck` — ✅ clean.
- `npm test` (Vitest) — ✅ **37 files / 274 tests**, all passing after this
  audit fixed 2 time-dependent habit-calendar tests (they assumed mid-month
  days are in the past; now they navigate to the always-past previous month).
  Test-only change; no product behavior modified.
- Lint config present (`eslint-config-next`); production build verified
  previously per `docs/redesign-checklist.md` (16 routes).
- No `.env` files committed (correct). Secrets only via env (correct).

## 6. Design system

"Cinematic industrial graphite + muted gold `#D5A64A`" dark theme, Inter +
Archivo Black, brand emblem, full a11y/responsive/contrast QA history
(`docs/redesign-checklist.md`). Spec §6 *suggests* a green palette
(`#34D399`) — decision required (see implementation plan, decision D2).
Shared components largely satisfy spec §6 list: page-header, stat-card,
empty-state, priority-badge, confirm-dialog, section-header, plus ~40 ui/
primitives. Missing: data-table component, breadcrumb component.

## 7. Deployment & operations

- Vercel (`vercel.json`: root lockfile install, build from root, output
  `frontend/.next`) and Netlify (plugin) configs; Docker multi-stage
  (deps → builder → runner, non-root, LF-safe) with `DOCKER_AUDIT_REPORT.md`.
- Supabase email ops scripted: `npm run configure:auth-email` /
  `check:auth-email` (Management API; DRY_RUN supported; secrets never
  printed).
- No monitoring/error-tracking wired yet (spec Phase 12).

## 8. Risks & observations

1. **Architecture fork (highest impact):** spec's NestJS+Prisma vs existing
   Supabase service layer. Rebuilding would discard working, tested code
   (violates spec rule 2) — decision required (architecture doc, D1).
2. Client-side Supabase calls mean business rules (e.g. progress recalc)
   run in the browser; RLS protects data but server-side enforcement is
   thinner than a NestJS API would be.
3. Two time-dependent test bugs found pattern-wide risk: audit other
   date-relative tests (only these two were affected; suite is green).
4. `NEXT_PUBLIC_*` keys are public-by-design (anon key + RLS) — safe, but
   any future server-side secret must stay server-side.
5. No e2e (Playwright) layer yet; spec Phase 11 expects one.
6. Habit streaks support daily/weekly only; custom frequencies need
   careful streak semantics (spec explicitly warns).
7. No timezone handling beyond `todayKey()` local-date helpers; spec wants
   stored UTC + display TZ (profiles table exists, no timezone column yet).
