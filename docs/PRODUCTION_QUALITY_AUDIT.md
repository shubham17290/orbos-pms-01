# Production Quality Audit — Phase 2

**Date:** 2026-12-01
**Repository:** Orb OS (`C:\000 orb os`)
**Scope:** architecture, data fetching, accessibility, error handling, security,
performance, testing and documentation — implemented incrementally on top of the
verified Phase 1 baseline.

---

## 1. Baseline

The repository was cloned locally and installed with `npm install`. Before any
change the baseline was verified:

| Check | Baseline result |
| --- | --- |
| `npm test` | 274 / 274 tests passing (37 files) |
| `npm run typecheck` | clean |
| `npm run build` | succeeded, all routes compiled |

No production data, secrets, RLS policies or existing tests were removed or
weakened.

---

## 2. Executive summary

The Phase 2 pass focused on four concrete weaknesses found in the audit:

1. **Duplicated data-fetching lifecycle.** `use-habits`, `use-activity` and
   `use-routines` each re-implemented the same mount / refresh / dedupe logic.
   They now delegate to the shared `useAsyncResource`.
2. **Global-only cache invalidation.** Every mutation bumped one global version,
   so checking a habit refetched tasks, goals and everything else mounted. A
   resource-scope invalidation API (`invalidate('habits')`) was added while
   keeping `notifyDataChanged()` for explicit Retry/Refresh actions. Mutations
   now refetch only what they touch.
3. **Pages bypassing the shared hooks.** Dashboard, Habits and Routines ran
   their own copies of the fetch lifecycle. They now use `useHabits`,
   `useHabitEntriesForHabits` and `useRoutines`, sharing in-flight dedupe and
   targeted invalidation. The Dashboard's habit entries are one batched query.
4. **Accessibility gaps.** Added a skip link, a focusable `<main id="main-content">`,
   `role="status"`/`aria-live` loading announcements, `role="alert"` error
   panels, `aria-hidden` skeletons, and replaced a blocking `window.confirm`
   goal deletion with the existing accessible `ConfirmDialog`.

A latent infinite-render bug introduced by the migration (unstable `?? []`
fallbacks feeding effect dependencies) was found during test verification and
fixed with stable module-level empty constants before the suite was allowed to
pass.

---

## 3. Findings and priority

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| 1 | `useAsyncResource` copy-pasted into three feature hooks | Medium | Fixed |
| 2 | Mutation invalidation refetched every mounted resource | Medium | Fixed |
| 3 | Dashboard fetched habits manually, bypassing dedupe/stale-while-revalidate | Medium | Fixed |
| 4 | Habits and Routines pages duplicated load/error/loading state | Medium | Fixed |
| 5 | No skip-to-content link; `<main>` had no target id | High (WCAG 2.4.1) | Fixed |
| 6 | Loading states not announced to screen readers | Medium (WCAG 4.1.3) | Fixed |
| 7 | Error panels lacked `role="alert"` | Low (WCAG 4.1.3) | Fixed |
| 8 | Goal deletion used blocking `window.confirm` | Medium (WCAG 2.1.1 / UX) | Fixed |
| 9 | Page skeletons flashed during background refresh on several pages | Low | Fixed for Goals/Tasks/Calendar/Planner/Goal detail/Habits/Routines/Dashboard |
| 10 | Resource-key mapping is string-based and silently falls back to global | Low | Documented + tested |
| 11 | Local Supabase integration suite cannot run without Docker | Blocker | Documented |

---

## 4. Changes delivered

### 4.1 Architecture and data fetching

**`frontend/hooks/use-data-refresh.tsx`**
- Added `RESOURCE_SCOPES` (`goals`, `tasks`, `habits`, `routines`, `activity`).
- Added `scopeForResourceKey(key)` to map async-resource keys (including
  parameterised keys such as `goal:<id>`, `habit:<id>`, `habit-entries:*`) to a
  scope.
- Added `invalidate(scope | scopes[])` backed by per-scope counters.
- Kept `version` and `notifyDataChanged()` unchanged for compatibility and for
  explicit "reload everything" paths.

**`frontend/hooks/use-async-resource.ts`**
- Subscribes to the counter for its own scope; changing one scope no longer
  refetches unrelated resources.
- `reload()` still bumps the global version, preserving existing Retry
  behaviour on every page.
- Updated the doc comment to describe targeted invalidation (the old comment
  documented global-only refresh as a permanent limitation).

**Feature hooks**
- `use-habits.ts`, `use-activity.ts`, `use-routines.ts` now use the shared
  `useAsyncResource` instead of private copies.
- Mutation hooks call `invalidate(...)`:
  - habits → `['habits']` or `['habits', 'activity']` for check-ins
  - routines → `['routines']` or `['routines', 'activity']` for completions
  - activity log → `['activity']`
- Added `useHabitEntriesForHabits(ids, date?)` for the batched entries query.

**Pages migrated to shared resources**
- `frontend/app/dashboard/page.tsx`: `useHabits()` +
  `useHabitEntriesForHabits(..., today)`; removed the manual effect and local
  loading/error state. Entries remain one query rather than 1+N.
- `frontend/app/habits/page.tsx`: `useHabits()` + batched entries; streaks are
  derived from resource data; loading/error are stale-aware.
- `frontend/app/routines/page.tsx`: `useRoutines()`; removed the local loader.

**Mutation call sites**
Task/goal dialogs, subtask list, dashboard, tasks, goals, goal detail,
calendar, planner, habits and routines now invalidate the scopes they write
(tasks and goals also invalidate `activity` because their services write activity
logs).

### 4.2 Accessibility (WCAG 2.2 AA where practical)

- Skip link as the first focusable element in the authenticated shell, targeting
  `<main id="main-content" tabIndex={-1}>`.
- `role="status"` + `aria-live="polite"` on the auth bootstrap and on every
  page-level loading skeleton; skeleton visuals marked `aria-hidden` and a
  visually hidden "Loading…" label supplied.
- `role="alert"` on every load-error panel (Dashboard, Tasks, Goals, Goal
  detail, Calendar, Planner, Habits, Routines, Activity).
- Goal deletion now uses `ConfirmDialog` (AlertDialog semantics, focus trap,
  Escape/cancel handling) instead of `window.confirm`.
- Existing heading hierarchy preserved: shell `<h1>` from the header, `<h2>`
  section headers, `<h3>` card headings.
- No colour-token or design-system changes were made.

### 4.3 Error handling and UX

- Error panels consistently show the underlying typed service message and a
  Retry action.
- Background refreshes keep stale data visible (skeleton only when there is no
  data yet) on Dashboard, Tasks, Goals, Goal detail, Calendar, Planner, Habits
  and Routines.
- `ConfirmDialog` already disables actions while pending; reused rather than
  introducing a second confirmation pattern.

### 4.4 Testing

- Updated test mocks to the new `useDataRefresh` contract
  (`scopeVersions`, `invalidate`, `scopeForResourceKey`).
- Added assertions that routine completion invalidates
  `['routines', 'activity']`.
- Added a targeted-invalidation test: invalidating `tasks` refetches tasks once
  and leaves goals untouched.
- Added a full `scopeForResourceKey` mapping test, including the global
  fallback.
- Existing date-sensitive habit tests remain on day 1 (today) so they do not
  become future dates.

### 4.5 Documentation

- Updated `docs/API.md`: replaced the "Global data refresh" limitation with the
  targeted-scope behaviour, and corrected the habits note to describe the
  batched entries query.
- Added this audit document.

---

## 5. Decisions and trade-offs

- **No React Query / SWR.** The app already has a shared resource hook with
  in-flight dedupe and stale-while-revalidate. Adding a caching library would
  duplicate that behaviour, increase bundle size and require reworking every
  page. The scope invalidation API delivers the needed benefit with a small,
  local change.
- **Coarse scopes, not per-key invalidation.** Five scopes match the domain and
  keep the API simple. The cost is that editing one goal refetches the goal list
  and detail, which is acceptable at this data scale. `scopeForResourceKey`
  centralises the mapping so it can be made finer later without touching pages.
- **Global refresh retained.** `notifyDataChanged()` still exists and is used
  by explicit Retry/Refresh buttons and the Settings profile save. Removing it
  would have changed retry semantics and test expectations for no user benefit.
- **`useAsyncResource` still dedupes only in-flight requests.** Resolved data
  is not cached across mounts. This preserves existing freshness semantics and
  avoids stale data; the performance win is avoiding duplicate concurrent
  requests, not serving stale data.
- **No schema or RLS changes.** Security review found the existing user scoping
  sound; changing it was out of scope and riskier than the UI work.

---

## 6. Security review

Reviewed:

- `backend/supabase/migrations/20261122120000_add_user_scoping.sql`
- `backend/supabase/migrations/20261122120001_create_habits_routines_activity_profiles.sql`
- `backend/services/tasks.service.ts`
- `backend/services/habits.service.ts`

Findings:

- Every user-owned table has RLS enabled with `auth.uid() = user_id`
  (`auth.uid() = id` for `profiles`) on SELECT, INSERT, UPDATE and DELETE.
- Services consistently scope queries by the authenticated user
  (`requireUserId()` / `.eq('user_id', userId)`), and validate input through
  Zod schemas before writes.
- Habit entry batches are scoped by `user_id` and `habit_id`.
- Service errors are typed (`ApiError` subclasses) and intended for display;
  no new raw PostgREST errors are surfaced.
- In-flight resource promises are cleared on `SIGNED_OUT`
  (`clearInflightLoads()`), so a new session cannot mount onto a request
  started for the previous user.
- No secrets were added; `.env.local` remains gitignored, and no environment
  file is committed.

No security regressions were introduced by this pass.

---

## 7. Verification results

Commands were run from the repository root on 2026-12-01.

### Unit / component tests

```
npm test

Test Files  37 passed (37)
     Tests  277 passed (277)
```

Baseline was 274; the +3 are the targeted-invalidation test and two
`scopeForResourceKey` tests (known-key mapping and global fallback).

### Typecheck

```
npm run typecheck
> nextjs@0.1.0 typecheck
> tsc --noEmit -p frontend/tsconfig.json
```

No errors.

### Production build

```
npm run build
```

Succeeded (18/18 static pages generated). All application routes compiled
and prerendered as before, including `/dashboard`, `/habits`, `/routines`,
`/tasks`, `/goals`, `/goals/[id]`, `/planner`, `/calendar`, `/activity` and
`/settings`.

The build prints the pre-existing `@supabase/realtime-js` "Critical
dependency: the request of a dependency is an expression" webpack warning and
an outdated `caniuse-lite` notice. Neither is caused by this pass and neither
fails the build.

### Not run

- `npm run test:db` — requires a running Supabase/Postgres instance.
- Live end-to-end sign-up/data journey — requires the Supabase stack.

---

## 8. Blockers

**Local Supabase cannot start on this machine.** `npx supabase start` fails
with `DockerLifecycleInspectError`; the Docker CLI is installed but there is no
Docker daemon/Docker Desktop and no Docker inside WSL. The temporary local
Supabase config created for the attempt was removed so the repository does not
ship an unverified environment file.

Consequences:

- Database integration tests and live RLS verification could not be re-run in
  this environment.
- The existing live verification recorded in `docs/API.md` (9/9 PASS on
  2026-11-26) remains the last database evidence and was not contradicted by
  this pass, because no migrations or service queries were changed.

---

## 9. Remaining risks and recommendations

1. **String-key mapping drift.** A new resource key that is not added to
   `scopeForResourceKey` silently falls back to the global scope, so it will
   only refresh via an explicit global bump. The mapping test covers today's
   keys; add the new key and a test whenever a resource hook is introduced.
2. **No live E2E in CI.** Unit and component tests do not prove PostgREST/RLS
   behaviour. Run `npm run test:db` and the sign-up journey in an environment
   with Docker before the next release.
3. **Activity pagination** still refreshes on the global version and the
   `activity` scope; it is correct but remains a manual loader rather than a
   shared resource. Migrating it is a reasonable next step if pagination grows.
4. **Error messages are shown verbatim.** This is by design for the typed
   service errors, but a future localization/UX pass may want friendlier copy
   for `database_error` while keeping the detail in logs.
5. **Bundle size** is unchanged in character; the Dashboard/Habits/Routines
   pages still carry their feature components. A later pass could split the
   habit calendar/dialog code if first-load size becomes a concern.

---

## 10. Suggested next phase

1. Run the database integration suite and a manual sign-up → CRUD journey on a
   machine with Docker; record the results in `docs/API.md`.
2. Add a lightweight CI workflow for `npm test`, `npm run typecheck` and
   `npm run build`.
3. Migrate the Activity page's paginated loader onto a shared resource (or a
   small paginated variant of `useAsyncResource`) to complete the data-layer
   consolidation.
4. Add a component test for the skip link and `main` landmark so the
   accessibility contract cannot regress silently.
5. Consider per-entity scopes (`goal:<id>`, `habit:<id>`) only if list sizes or
   refetch traffic justify the extra bookkeeping.
