# Architecture — Orb OS Personal Management System

Phase 00 deliverable · 2026-12-04. Companion to `docs/repository-audit.md`
and `docs/requirements/project-01-master-spec.md` (§7, §9, §13).

## 1. Current architecture (as-built)

```
┌──────────────────────────────────────────────────────────┐
│  Next.js 13 (App Router, single deployment)              │
│  frontend/app/*          pages (9 routes)                │
│  frontend/components/*   layout / shared / ui (shadcn)   │
│  frontend/features/*     dashboard, goals, tasks         │
│  frontend/hooks,lib      use-planner-data, dates, zod    │
│          │  import via @backend/* alias (externalDir)    │
│  backend/services/*      domain services (TS, in-process)│
│  backend/lib/*           supabase client, zod validation,│
│                          typed errors, current-user      │
│  backend/types,constants domain model                   │
└──────────────────────────┬───────────────────────────────┘
                           │ supabase-js (browser, anon key)
                ┌──────────▼──────────┐
                │  Supabase           │
                │  Postgres (9 tables,│
                │  RLS owner-scoped)  │
                │  Auth (email)       │
                └─────────────────────┘
```

Properties that matter:

- **Modular monolith by directory**: each service file owns its domain
  (goals, tasks, habits, routines, activity, account, auth) — the spec's
  module ownership rule (§10) is already satisfiable in this shape.
- **Security posture**: RLS is the authorization boundary; services always
  scope queries by `requireUserId()`; zod validates every input; typed
  `ApiError` hierarchy with user-friendly translation (`result.ts`).
- **One deployable**: Vercel/Netlify/Docker all ship the same Next app.

## 2. The architecture decision (D1) — data/backend layer

The spec recommends **NestJS + Prisma REST** (§7). The repo has a working
**Supabase-backed service layer** with 274 passing tests, RLS-hardened
schema, and real auth flows. Three options:

### Option A — Keep and evolve the Supabase service layer (recommended)
- Treat `backend/services/*` as the modular-monolith domain layer; add
  modules (notes, events, insights, assistant) in the same pattern.
- Where the spec wants server-enforced logic, use **Postgres functions
  (RPC) + triggers** (e.g. progress recalculation) so integrity does not
  depend on the browser.
- Keep service signatures transport-agnostic so a future NestJS gateway
  can wrap them without touching the UI (integration-ready per spec §18).
- Pros: no rewrite, fastest path to missing modules, RLS already proven.
- Cons: not NestJS; REST API contracts exist only as TS functions until a
  gateway exists.

### Option B — Build NestJS + Prisma per spec, migrate incrementally
- Stand up `backend/` NestJS (new port), Prisma schema mirroring the
  9 tables, module APIs per spec §11; frontend swaps service-by-service.
- Pros: literal spec compliance, real REST contracts, server-side logic.
- Cons: weeks of runway before *any* user-visible feature; two auth
  systems to reconcile (Supabase Auth vs identity service); duplicates
  working code.

### Option C — Hybrid (A now, B boundary later)
- Option A immediately; additionally define **REST contract docs**
  (`docs/api-contracts/`) matching service signatures, so the eventual
  NestJS gateway (or Orb OS central identity) implements documented
  contracts instead of reverse-engineering.

**Recommendation: C** — evolve the service layer now, document contracts
as we go, revisit a NestJS gateway only when an actual consumer exists
(Orb OS project 02+ or mobile). Decision needed from product owner.

## 3. Domain model evolution (spec §9 → Supabase)

New tables required by missing modules (all RLS owner-scoped, FK to
`auth.users`, UTC timestamps):

| Table | Module | Notes |
|---|---|---|
| `calendar_events` | 06 Calendar | title, description, category, start/end timestamptz, all_day bool, reminder settings |
| `notes` | 08 Notes | title, body (Markdown), category, pinned, archived, timestamps |
| `note_tags` / join or `tags text[]` | 08 Notes | search + filter |
| `notifications` | Dashboard/notifications centre | user_id, type, payload jsonb, read_at |
| `ai_conversations`, `ai_messages` | 11 Assistant | messages store role, content, tool calls jsonb, action approval state |

Column additions: task `status` value `cancelled` + recurrence fields
(`recurrence_rule`, `recurrence_parent_id`); goal statuses
`not_started`/`on_hold`/`cancelled` + extended categories; milestone
`description`/`priority`; `profiles.timezone` (store UTC, display TZ).

Migration policy: append-only Supabase migrations (existing 5 are never
edited); update `full_setup.sql`/`verify_setup.sql` in lockstep.

## 4. AI assistant architecture (spec §13)

Separate integration layer, not coupled to DB operations:

```
frontend/app/assistant  ──▶  /api/assistant route handler (Next API, server-side)
                              │  holds LLM API key (NEVER in client bundle)
                              │  auth: Supabase session (server-verified)
                              ▼
                        Orchestration layer
                        ├── context retrieval (read-only service calls,
                        │   scoped to authenticated user)
                        ├── tool registry: read tools auto-run;
                        │   write tools (create_task, create_goal, …)
                        │   return PROPOSED actions
                        └── action approval: proposals persisted with
                            pending → approved/rejected state; only
                            approved actions execute via services
```

- Conversations/messages persisted (`ai_conversations`, `ai_messages`).
- AI output is always labelled as AI-generated; executed actions report
  actual outcomes from service results (no fabricated success).
- LLM provider abstraction: single `lib/ai/llm-client.ts` interface so
  the provider (OpenAI/Anthropic/other) is a config choice.
- Rate limiting + conversation length caps server-side.

## 5. Frontend structure evolution

New routes under the existing App Router (spec §8 adapted to this repo):
`frontend/app/{notes,insights,assistant,milestones}/page.tsx`; nav items
added to `frontend/config/navigation.tsx` (spec §4 list). Milestones gets
its own page reading from the existing goals service (no schema change
needed) to satisfy the navigation spec without duplicating logic.

Design tokens: single source `frontend/app/globals.css` + `tailwind.config.ts`.
If the palette decision (D2) changes accent colors, it is a token-level
change; components reference tokens only (verified during redesign QA).

## 6. Testing strategy (spec §15)

- Unit (Vitest): extend to goal progress variants, new status transitions,
  recurrence rules, custom-frequency streaks, analytics calculations,
  timezone helpers.
- Integration: service tests already mock Supabase; add contract tests for
  new modules; DB integration harness exists (`scripts/db-integration-test.py`
  + `run-db-integration-test.sh`) for real- Supabase verification.
- E2E: introduce **Playwright** in Phase 11 (auth → goal → milestone → task
  → planner → habit → notes happy paths + cross-user access denial).
- Security: RLS cross-user tests in DB integration; input-validation tests
  per module (pattern exists in `validation.test.ts`).

## 7. Deployment & environments

- Vercel is the primary target (root `vercel.json` already correct);
  Docker image is the portable fallback.
- Environments: local (`.env.local`), preview (Vercel env), production.
  `NEXT_PUBLIC_SITE_URL` must match each deployment origin for auth links.
- Phase 12 adds: error tracking (e.g. Sentry), uptime monitoring, Supabase
  PITI/backups verification, and a release checklist.

## 8. Orb OS integration boundaries (spec §18)

Project 01 stays an independent domain:
- All tables owner-scoped (`user_id` FK to `auth.users`) — the future
  central identity service can replace Supabase Auth without touching
  domain tables.
- Service functions are the only data access path (no raw client queries
  in components) — a future API gateway re-exports the same operations.
- Cross-project features (education/finance/health) read from Project 01
  only through documented contracts (`docs/api-contracts/`), never by
  reaching into its tables.
