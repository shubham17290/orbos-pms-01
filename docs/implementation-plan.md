# Implementation Plan — Reconciled Roadmap

Phase 00 deliverable · 2026-12-04. Maps the master spec's 13 phases
(§14) onto what this repository **already has** (see
`docs/repository-audit.md`). Rule: one phase at a time, verified before
the next; every phase ends with a report in `docs/development-reports/`.

## Guiding principles for this repo

1. The app already has real persistence and real auth — the spec's
   "frontend-first with mock data" instruction is **moot**: we extend a
   working system, we do not rebuild on mocks (and we never fake data).
2. Existing working functionality is never discarded without justification
   (spec rule 2). Where the spec and the repo disagree, we raise a
   **decision (D#)** for the product owner instead of silently choosing.
3. Every new module follows the established pattern: zod schema → service
   (owner-scoped, typed errors) → mapper → page/dialogs → tests → docs.

## Open decisions (block or shape phases)

| # | Decision | Options | Default if no answer |
|---|---|---|---|
| D1 | Backend/data layer | A: keep Supabase services · B: NestJS+Prisma rebuild · C: A + documented REST contracts (**recommended**) | C |
| D2 | Design palette | Keep graphite+gold (QA'd) · Adopt spec green `#34D399` · Keep graphite surfaces, switch accent to green | Keep graphite+gold |
| D3 | First build phase | Notes (Module 08) · Insights (Module 10) · Calendar events (Module 06) · Taxonomy alignment first | Notes |
| D4 | Taxonomy alignment | Adopt spec statuses/categories exactly (migration + UI) · Keep current, map in UI · Partial (add `cancelled`/`not_started`/`on_hold` now, categories later) | Partial |

## Phase 00 — Discovery & Planning ✅ (this document set)

Deliverables produced: repository audit, requirements doc (master spec),
architecture doc, implementation plan, baseline stabilization
(2 time-dependent tests fixed → 274/274 green). Report:
`docs/development-reports/phase-00.md`.

## Phase 01 — Foundation ⚠️ mostly done; small remainder

Existing: design tokens, AppShell/Sidebar/Header, shadcn primitives,
responsive layout, global search, quick-add menu.
Remaining: add nav entries for **Milestones, Notes, Insights, Assistant**
(routes arrive with their phases; nav items appear when the first one
lands to avoid dead links); breadcrumb component; data-table primitive
(needed by notes/activity/insights later).

## Phase 02 — Dashboard ⚠️ mostly done

Existing: stats, today's tasks, goal progress, habit check-ins, weekly
activity, quick add, skeletons, error states.
Remaining: personalized welcome (name + date/time), upcoming-deadlines
widget, calendar overview widget, AI insights widget placeholder
(honest "not yet implemented" empty state until Phase 10), widget
visibility preferences (defer customizable arrangement until preferences
storage exists).

## Phase 03 — Goals & Milestones ⚠️ core done

Remaining: spec status/category taxonomy per D4; milestone description +
priority fields; standalone **Milestones** page (aggregate view, timeline);
goal review notes; goal completion history view. Progress rule stays:
derived from milestones/tasks, `manual_progress` fallback — never arbitrary.

## Phase 04 — Task Management ⚠️ core done

Remaining: `cancelled` status + reopen (per D4); recurring tasks
(rrule-style fields + materialization logic + unit tests — spec warns
about recurrence correctness); milestone association on tasks; task
history (already logged in activity — add a task-scoped view); bulk
actions (complete/move/delete with confirm dialog).

## Phase 05 — Planner & Calendar ⚠️ partial

Existing: week planner, month calendar with task/goal dots.
Remaining: daily planner view (today's priorities + scheduled blocks);
monthly planner view (objectives, milestones, review); **CalendarEvent**
entity + CRUD + month/week/day calendar rendering; distinguish scheduled
time vs deadlines in UI copy and data; schedule conflict detection
(overlap checks on events + due-time tasks) with clear warnings;
milestone visibility on calendar.

## Phase 06 — Habits & Routines ⚠️ core done

Remaining: custom frequency (e.g. every N days, specific dates) with
correct streak semantics + unit tests; habit statistics (per-habit
consistency %, best streak, monthly trend — real data only); routines:
today view with run-through check-off and history.

## Phase 07 — Notes & Activity History 🚫 Notes missing / Activity done

Remaining: **Notes module** — `notes` table (+ tags), service, page with
CRUD, pin, archive, search, category, Markdown rendering, note→goal/task
association; autosave deferred until save-confirmation + conflict handling
exist (explicit edit/save button first); activity history: add filtering
by type + date range (service supports some already).

## Phase 08 — Insights & Analytics 🚫 dedicated page missing

Build **Insights** page: every metric has a written definition
(`docs/architecture/` appendix or inline): completion rate = completed ÷
(created|planned) per period; overdue counts from actual due dates; habit
consistency = completed ÷ applicable days; goal throughput; weekly/monthly
trends vs previous period (real comparisons only). Recharts (already a
dependency) for charts. No fabricated numbers, ever.

## Phase 09 — Backend & Database → per D1

If D1 = C (recommended): this phase becomes **schema completion + RPCs +
contract docs** — new tables (events, notes, notifications, ai_*),
timezone column, status migrations, Postgres functions for server-enforced
integrity (progress recalc), `api-contracts/` docs per service. No NestJS
rewrite unless the owner chooses D1 = B.

## Phase 10 — AI Assistant 🚫 missing (highest-value new capability)

Per architecture doc §4: server route holding the LLM key; provider
abstraction; read tools (profile, tasks, goals, events, habits,
productivity) auto-run; write tools produce **proposals** requiring user
approval; conversation persistence; AI-labelled output; rate limits.
Ships behind a nav item with honest empty state before this phase lands.

## Phase 11 — Integration & Testing

Playwright e2e (auth → goal → milestone → task → planner → habit → notes
→ assistant approval flow); cross-user RLS tests; responsive sweep; perf
check (bundle size, query counts); security review (headers, input fuzz,
auth redirects); data integrity verification (verify_setup.sql + new checks).

## Phase 12 — Deployment & Release

Vercel production env vars audit; custom SMTP verified end-to-end;
Supabase backups/PITR enabled; error tracking + uptime monitoring; docs
complete (README, API contracts, runbooks); beta release + feedback loop.

## Immediate next steps (order)

1. Owner answers D1–D4 (asked at the end of Phase 00).
2. **Phase 01 remainder** (nav + breadcrumbs + data-table primitive).
3. **Chosen build phase** (default: Notes) — schema migration → service +
   tests → page → docs → report.
4. Continue down the phase list; dashboard AI placeholder before Phase 10.

## Verification cadence (every phase)

`npm run typecheck` · `npm test` · `npm run lint` · `npm run build`
(at milestones) · manual route check · diff review · small commits ·
phase report with PASS/FAIL/BLOCKED verdict (spec §16 format).
