# Phase 05 (part 1) — Calendar Events — Completion Report

- **Phase number & title:** Phase 05 — Planner & Calendar (calendar events
  slice: spec Module 06 event CRUD + Module 05 conflict detection).
- **Date:** 2026-12-04 · **Branch:** `arena/71c4e71a-orbos01`
- **Context:** PR #18 (D4 taxonomy) was merged to `main` first, per the
  owner's instruction to proceed to the next phases.

## Initial repository state

`main` at the D4 taxonomy merge. Working tree clean; 309/309 tests.

## Files created

- `backend/supabase/migrations/20261204120200_create_calendar_events.sql`
- `backend/services/events.service.ts`
- `backend/services/__tests__/events.service.test.ts` — 15 tests
- `frontend/features/calendar/components/event-form-dialog.tsx`
- `frontend/app/calendar/__tests__/calendar-events.test.tsx` — 5 tests
- `docs/development-reports/phase-05-calendar-events.md` — this report

## Files modified

- `backend/types/planner.ts` — `CalendarEvent` type
- `backend/lib/validation.ts` — `dateTimeSchema`, `eventInputSchema`, `eventPatchSchema`
- `backend/services/mappers.ts` — `CalendarEventRow` + `mapCalendarEvent`
- `backend/supabase/full_setup.sql` — migration 8 appended (header says eight)
- `backend/supabase/verify_setup.sql` — 11 tables / 44 policies / 11 FKs / 14 checks
- `frontend/hooks/use-planner-data.ts` — `useEvents()`
- `frontend/app/calendar/page.tsx` — events in month cells (timed = primary dot, all-day = muted dot), Events section in the day panel (time range, category, description, edit/delete), "Add event" buttons, delete confirm
- `frontend/app/calendar/__tests__/calendar-dots.test.tsx`, `calendar-goals.test.tsx` — mocks gained `useEvents`; one obsolete guard test ("says Add task, not Add event") updated — the guard contradicted the spec Module 06 feature this phase implements
- `docs/API.md` — events service section, migration table, 11-table/14-check wording

## Files deleted

None.

## Features implemented

Spec Module 06 (event CRUD, start/end time, all-day events, categories,
date navigation) and Module 05 conflict detection: month-grid event dots,
day-panel event list with edit/delete (confirm dialog), create/edit dialog
with date + start/end time or all-day switch, **live schedule-conflict
warning** listing overlapping events (any overlap counts; touching
intervals do not; all-day events excluded by design — they carry no
specific times). Distinguishes scheduled time (events) from deadlines
(tasks) in UI copy. Inverted ranges rejected with readable errors.

## A real bug the tests caught

My first integration of `eventsByDate` placed a `useMemo` **after** the
page's loading/error early returns — a React rules-of-hooks violation
that crashed the page on the loading→loaded transition. The page tests
caught it immediately; the memo moved above the early returns (hook order
is now unconditional). This would have broken the deployed app.

## Dependencies added

None.

## Commands executed

`npm run typecheck` · `npm test` ×3 · targeted `npx vitest run` ×4 ·
`npm run lint` · live `create_migration` + introspection via Supabase
connector · `git commit`.

## Verification results

| Check | Result |
|---|---|
| TypeScript | ✅ PASS |
| Tests | ✅ PASS — 42 files / **329/329** (20 new: 15 service + 5 page) |
| Lint | ✅ PASS — 0 warnings |
| Live DB | ✅ migration 8 applied + introspected (4 policies, 0 anon grants, 4 CHECKs incl. `calendar_events_time_order_check`, 3 indexes) |
| Production build | ⚠️ deferred (sandbox egress limitation, unchanged) |

## Known issues / remaining in Phase 05

- Daily/monthly planner views, time blocks and week/day calendar grids are
  still open (the week planner exists; the month calendar now shows events).
- External calendar integrations: explicitly NOT implemented (spec says do
  not assume they exist until built and tested).
- Milestone due dates render on the goals dots; a dedicated milestone
  marker could be added later.

## Security observations

- RLS owner policies mirror migrations 3/6; anon revoked; cross-user
  isolation covered by service tests (foreign fetch → null, foreign
  update/delete → NotFoundError with rows intact).
- No secrets introduced; migration applied via the authenticated
  Management API.

## Git commit IDs

`6f1bacf` migration + service · UI/docs commit follows this report.

## Verdict

**PASS** (build verification deferred as documented).

## Recommended next phase

Phase 08 — Insights & Analytics page (real-data metrics with written
definitions), then the Phase 05 remainder (daily/monthly planner views).
