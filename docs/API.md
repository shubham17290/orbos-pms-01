# Orb OS API reference

The app has no separate backend server. Its API is the TypeScript service
layer in `backend/services/`, imported by the frontend through the
`@backend/*` path alias. Every service function talks directly to Supabase
(Postgres + Auth) through the shared client in `backend/lib/supabase.ts`.

## Contents

- [Setup](#setup)
- [Auth & per-user data](#auth--per-user-data)
- [Errors](#errors)
- [Validation](#validation)
- [Services](#services)
  - [Auth](#auth-service)
  - [Tasks](#tasks-service)
  - [Goals & milestones](#goals--milestones-service)
  - [Habits](#habits-service)
  - [Routines](#routines-service)
  - [Activity log](#activity-log-service)
- [Behaviour notes](#behaviour-notes)
- [Testing](#testing)
- [Known limitations](#known-limitations)

## Setup

### Environment variables

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous/public API key |
| `NEXT_PUBLIC_SITE_URL` | Optional canonical origin for auth email links (e.g. `https://your-app.example`). Falls back to `window.location.origin`. |

Set them in `.env.local` (never committed) for local development, and as
build arguments / runtime environment for Docker, Vercel, or Netlify. Note
that `NEXT_PUBLIC_*` values are inlined into the JavaScript bundle at build
time, so they must be present when `next build` runs. Calling any service
without them throws an `ApiError` with code `configuration_error`.

### Database setup

The database is 14 tables in the `public` schema, all owner-scoped with row
level security: `goals`, `goal_milestones`, `tasks`, `profiles`, `habits`,
`habit_entries`, `routines`, `routine_activities`, `activity_logs`, `notes`,
`calendar_events`, `ai_conversations`, `ai_messages`, `ai_actions`. The
migrations live in `backend/supabase/migrations/` (in order: core tables,
per-user scoping, habits/routines/activity/profiles, drop avatar_url,
manual progress, notes, status taxonomy, calendar events, AI assistant).

- Fresh project, one shot: paste `backend/supabase/full_setup.sql` into the
  Supabase SQL Editor and run it. It applies the nine migrations in order
  and ends with `NOTIFY pgrst, 'reload schema'` so the API picks the tables
  up immediately. Re-running it is safe. Never run migration 1 on its own:
  it grants `anon` full CRUD, and only migration 2 takes that away.
- Verify it: paste `backend/supabase/verify_setup.sql` into the SQL Editor
  and run it. It only reads the catalog and reports 15 checks — tables exist,
  RLS on, 56 owner policies and no `anon` policies left, `anon` has no
  grants, `authenticated` has full CRUD, `user_id` is NOT NULL, the
  `habit_entries` uniqueness guard, foreign keys to `auth.users`,
  indexes, `goals.manual_progress` present (migration 5), and
  `profiles.avatar_url` gone (migration 4). Every check must say PASS and the TOTAL row must say PASS (0 of
  11 checks failed) before the app is used with real data. If a check fails,
  re-run `full_setup.sql` and verify again.
- With the Supabase CLI installed instead: link the project first
  (`supabase link --project-ref <project-ref>` from `backend/` — this
  creates `backend/supabase/config.toml`, which the repo does not ship),
  then `supabase db push` from `backend/` applies the migrations the same
  way. Without the `link` step `db push` fails: there is no config for it
  to read. The SQL Editor path above is the blessed one if the CLI is not
  set up.

### Email delivery (required for real users)

Supabase's built-in mailer is a testing service: it **only sends to addresses
on the project's team** (otherwise `Email address not authorized`) and allows
**2 messages per hour for the whole project** (`email rate limit exceeded`).
The services translate both errors into plain language, but delivery to real
users requires custom SMTP:

- Dashboard: Authentication -> Emails -> SMTP Settings, or
- CLI: `npm run configure:auth-email` with the environment variables described
  at the top of `scripts/configure-auth-email.mjs`. It patches the project's
  auth config through the Supabase Management API (site URL, redirect
  allowlist, SMTP host/port/user/password/from address). Use `DRY_RUN=1` to
  inspect the request first.
- Check the saved setup any time with `npm run check:auth-email` (needs
  `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF`); it reports whether
  custom SMTP, the sender, the redirect allowlist, and the email templates
  are production-ready.

Providers include Resend, SendGrid, Postmark, AWS SES, and Brevo. Verify the
sending domain (SPF/DKIM) before relying on it.

### Supabase redirect URLs

Auth emails (confirmation, password reset, email change) link back into the
app at `/login`, `/reset-password`, and `/settings`. Allowlist each one in
the Supabase dashboard under Authentication -> URL Configuration ->
Redirect URLs, e.g. `https://your-app.example/login`,
`https://your-app.example/reset-password`, and
`https://your-app.example/settings` (plus `http://localhost:3000/*` for
local development). Without them Supabase falls back to the project's Site
URL, which often points somewhere the user is not browsing.

Set `NEXT_PUBLIC_SITE_URL` to the same canonical origin so every email link
is generated for the host that is allowlisted.

### Reliable email links (`token_hash`)

By default Supabase sends `{{ .ConfirmationURL }}`. An email app that
pre-opens links (Outlook Safe Links and similar scanners) consumes the
single-use token before the user clicks, producing `otp_expired`. PKCE
`?code=` links additionally only work in the browser that started the flow.

The landing pages accept `token_hash` links, which are verified inside the
page (`verifyOtp`) and therefore work on any device and survive link
prefetching. Use these templates under Authentication -> Emails -> Templates:

| Template | Link |
|---|---|
| Confirm signup | `{{ .SiteURL }}/login?token_hash={{ .TokenHash }}&type=signup` |
| Reset password | `{{ .SiteURL }}/reset-password?token_hash={{ .TokenHash }}&type=recovery` |
| Change email | `{{ .SiteURL }}/settings?email_changed=1&token_hash={{ .TokenHash }}&type=email_change` |

Email links are single-use and expire after an hour (Supabase default), and
each new email invalidates the previous ones. When a link is already used or
expired, Supabase redirects to the Site URL with
`#error=access_denied&error_code=otp_expired` in the hash; AppShell carries
that error to `/login?auth_error=otp_expired` (a plain redirect would drop
the hash) and the login page shows a banner explaining it with a one-tap
resend. The reset page also reads hash errors directly.

### Migrations

Apply the schema from `backend/` with the Supabase CLI. Link the project
first — the repo ships no `supabase/config.toml`, so `db push` cannot work
until one exists:

```bash
cd backend
supabase link --project-ref <project-ref>
supabase db push
```

(Prefer the SQL Editor path in [Database setup](#database-setup) if the CLI
is not set up: paste `backend/supabase/full_setup.sql` and run it.)

Migrations, in order:

| Migration | Contents |
|---|---|
| `20261109131232_create_goals_tasks_schema.sql` | `goals`, `goal_milestones`, `tasks` |
| `20261122120000_add_user_scoping.sql` | `user_id` on the above + per-user RLS |
| `20261122120001_create_habits_routines_activity_profiles.sql` | `profiles`, `habits`, `habit_entries`, `routines`, `routine_activities`, `activity_logs` |
| `20261127120000_drop_avatar_url.sql` | drops `profiles.avatar_url` |
| `20261127120001_add_manual_progress.sql` | `goals.manual_progress` |
| `20261204120000_create_notes.sql` | `notes` (pinned/archived/tags, goal/task links) |
| `20261204120100_align_status_taxonomy.sql` | widened goal/task status CHECKs (D4) |
| `20261204120200_create_calendar_events.sql` | `calendar_events` (start/end, all-day, categories) |
| `20261204120300_create_ai_assistant_tables.sql` | `ai_conversations`, `ai_messages`, `ai_actions` (approval lifecycle) |

## Auth & per-user data

- Sign-in is Supabase Auth (email + password). The session is managed by
  `supabase-js` itself; the app never handles tokens or passwords directly.
- Every domain row carries `user_id` (or `id` for `profiles`) referencing
  `auth.users`. Row level security restricts each row to its owner, and only
  the `authenticated` role has any grants. Anonymous users can read and write
  nothing. The original wide-open `anon` policies were removed by migration
  `20261122120000`.
- Every service call resolves the signed-in user first and scopes its queries
  to that user. With no session, services throw `UnauthenticatedError`
  (code `unauthenticated`).
- The frontend redirects signed-out visitors to `/login` (see
  `frontend/components/layout/app-shell.tsx`). Signed-in visitors to
  `/login` are sent to `/dashboard`.
- A `profiles` row is created automatically on first sign-in from the auth
  record (name from the sign-up form, email from the auth user). The stored
  email is kept in sync with the auth record, so a confirmed email change
  shows up in the profile.
- Auth emails link back into the app. The landing page completes whichever
  form the link uses: implicit `#access_token=...` (detected by supabase-js),
  PKCE `?code=...` (`exchangeCodeForSession`), or `?token_hash=...`
  (`verifyOtp`). Sign-up confirmation lands on `/login`, password reset on
  `/reset-password` (a form that sets the new password), and email change on
  `/settings`. Reset links expire after an hour and work once.
- A valid session is checked with `getAuthUser()`; the profile row is loaded
  separately, so a missing/failed `profiles` row never makes a valid email
  link look expired. `getCurrentUser()` is the profile-aware variant.
- Sign-up and sign-in return `{ user }` only. The session access token is
  never returned to callers — `supabase-js` manages the session itself.

## Errors

All services throw typed errors from `backend/lib/errors.ts` (re-exported by
`backend/services/result.ts`). `error.code` is stable; `error.message` is
safe to show to the user.

| Class | Code | Meaning |
|---|---|---|
| `UnauthenticatedError` | `unauthenticated` | No signed-in user |
| `NotFoundError` | `not_found` | The id does not exist (or belongs to another user) |
| `ValidationError` | `validation_error` | Input failed Zod validation; `issues` lists per-field messages |
| `ApiError` | `configuration_error` | Missing Supabase env vars |
| `ApiError` | `database_error` | Supabase returned an error (message included) |
| `ApiError` | `email_confirmation_required` | Sign-up succeeded but the project requires email confirmation before sign-in |
| `ApiError` | `invalid_credentials` | Wrong email or password |
| `ApiError` | `unknown_error` | Anything else |

## Validation

Inputs are validated with Zod (`backend/lib/validation.ts`) before any
database call. Limits mirror the database CHECK constraints and the frontend
form schemas.

- Ids must be UUIDs; foreign keys (`goalId`, `taskId`, `parentTaskId`,
  `habitId`, `routineId`) must reference an existing row owned by the caller,
  otherwise `NotFoundError`.
- Dates are `YYYY-MM-DD` and must be real calendar dates (`2026-02-30` is
  rejected). Times are 24-hour `HH:MM`.
- Titles/names: 1–200 characters. Descriptions: up to 2000 characters.
  Categories: 1–50 characters.
- Goal `targetDate` must not be before `startDate`; progress is an integer
  0–100; routine activity durations are 0–1440 minutes; habit `targetDays`
  are weekday indices 0–6 (0 = Sunday).
- A task cannot be its own parent, and a parent that would create a circular
  subtask chain is rejected.

## Services

All functions are `async`. Functions returning `void` still throw on missing
ids — a successful return means the change was applied.

### Auth service

`backend/services/auth.service.ts`

| Function | Description |
|---|---|
| `signUp({ name, email, password })` | Creates the auth user and profile. Returns `{ user }`. Throws `email_confirmation_required` when the project requires email confirmation, and `account_exists` when the address is already registered (Supabase returns an empty `identities` list and sends no email in that case). The confirmation email links to `/login`. |
| `signIn({ email, password })` | Signs in with password. Returns `{ user }`. Wrong credentials throw `invalid_credentials`; an unconfirmed email throws `email_confirmation_required`. |
| `getAuthUser()` | Returns `{ id, email, name }` for a valid session, or `null`. Does not touch the `profiles` table — use it to validate email links and route guards. |
| `getCurrentUser()` | Returns the signed-in user's profile, or `null`. Creates the profile row if it is missing. |
| `updateCurrentUser(patch)` | Updates the signed-in user's profile (`name`, `bio`, `theme`, `dateFormat`, `timeFormat`, `weekStartsOn`). Returns the updated profile. Email is changed via `requestEmailChange`, below. |
| `requestPasswordReset(email)` | Sends a Supabase password-reset email linking to `/reset-password`. |
| `exchangeAuthCode(code)` | Exchanges the PKCE `?code=` from an auth email link for a session. Throws a readable error for an invalid or expired link. |
| `verifyEmailLink(tokenHash, type)` | Verifies a `?token_hash=...&type=...` email link (works cross-device and survives link prefetching). Throws a readable error for an invalid or expired link. |
| `updatePassword(password)` | Sets a new password for the signed-in user (the reset-password page calls this with its recovery session). |
| `changePassword({ currentPassword, newPassword })` | Changes the signed-in user's password after verifying the current one by re-signing in with it. The new password must differ from the current one. |
| `requestEmailChange(newEmail)` | Sends a confirmation link to the new address; the auth email only switches once it is confirmed (link lands on `/settings`). |
| `resendConfirmationEmail(email)` | Re-sends the sign-up confirmation email. |
| `signOut()` | Signs out the current session. |

### Tasks service

`backend/services/tasks.service.ts`

| Function | Description |
|---|---|
| `fetchTasks()` | All of the caller's tasks, newest first. |
| `fetchTask(id)` | One task, or `null`. |
| `createTask(input)` | Creates a task. `goalId`/`parentTaskId` must exist. A task created with status `completed` gets `completedAt` set and logs a `task_completed` activity. |
| `updateTask(id, patch)` | Partial update. Moving to `completed` stamps `completedAt` and logs the completion; moving away clears it. Throws `NotFoundError` for a missing id. |
| `deleteTask(id)` | Deletes the task and its subtasks (foreign-key cascade). Throws `NotFoundError` for a missing id. |

### Goals & milestones service

`backend/services/goals.service.ts`

| Function | Description |
|---|---|
| `fetchGoals()` | All goals with their milestones, newest first. |
| `fetchGoal(id)` | One goal with milestones, or `null`. |
| `createGoal(input)` | Creates a goal at progress 0 and logs `goal_created`. |
| `updateGoal(id, patch)` | Partial update, including manual `progress`. Setting progress to 100 completes an active goal; dropping below 100 reopens a completed goal (unless a status is given explicitly). Archived goals are never moved by progress. Statuses `not_started`, `on_hold` and `cancelled` are user-managed and sticky — progress recalcs never rewrite them. |
| `deleteGoal(id)` | Deletes the goal and its milestones. The goal's tasks are kept and unlinked (`goal_id` set to null). |
| `createMilestone({ goalId, title, dueDate })` | Adds a milestone (next `position`). Throws `NotFoundError` when the goal is missing, then recalculates goal progress. |
| `updateMilestone(id, patch)` | Updates title, due date, or completion. A completion change recalculates goal progress. |
| `deleteMilestone(id)` | Deletes the milestone and recalculates goal progress. |

Goal progress is derived from milestones whenever a goal has any: the
percentage of completed milestones. Goals without milestones keep their
manually set progress. See [Behaviour notes](#behaviour-notes).

### Habits service

`backend/services/habits.service.ts`

| Function | Description |
|---|---|
| `fetchHabits()` / `fetchAllHabits()` | All of the caller's habits, newest first. |
| `fetchHabit(id)` | One habit, or `null`. |
| `createHabit(input)` | Creates an active habit. `targetDays` are deduplicated and sorted. |
| `updateHabit(id, patch)` | Partial update, including `active`. |
| `deleteHabit(id)` | Deletes the habit and its entries. |
| `fetchHabitEntries(habitId)` | All entries for a habit, oldest first. Throws `NotFoundError` for a missing habit. |
| `toggleHabitEntry(habitId, date, completed)` | Upserts the entry for a date (one entry per habit per day) and returns it. Checking a habit off logs a `habit_completed` activity. |
| `getHabitEntry(habitId, date)` | One entry, or `null`. |
| `computeStreak(habit, entries, today?)` | Frequency-aware `{ current, longest }` streaks (see below). `today` is an optional `YYYY-MM-DD` override, mainly for tests. |

### Routines service

`backend/services/routines.service.ts`

| Function | Description |
|---|---|
| `fetchRoutines()` | All routines with activities, newest first. |
| `fetchRoutine(id)` | One routine with activities, or `null`. |
| `createRoutine(input)` | Creates a routine and its activities (ordered as given). |
| `updateRoutine(id, patch)` | Partial update. If `activities` is supplied it **replaces** the routine's whole activity set, ordered as given; omit it to leave activities untouched. |
| `deleteRoutine(id)` | Deletes the routine and its activities. |
| `addRoutineActivity({ routineId, title, durationMinutes })` | Appends an activity at the next position. |
| `updateRoutineActivity(id, patch)` | Updates title, duration, or order of one activity. |
| `deleteRoutineActivity(id)` | Deletes one activity. |
| `reorderRoutineActivities(routineId, orderedIds)` | Reorders activities. `orderedIds` must list every activity exactly once. |
| `logRoutineCompletion(routineId)` | Logs a `routine_completed` activity. |

### Notes service

`backend/services/notes.service.ts`

| Function | Description |
|---|---|
| `fetchNotes(options?)` | The caller's notes, pinned first then newest edited. Server-side filters: `archived` (`false`/`true`/`undefined` = everything), `search` (case-insensitive on title or body; PostgREST filter-syntax characters are stripped from the term), `tag`, `category`, `goalId`, `taskId`. |
| `fetchNote(id)` | One note, or `null`. |
| `createNote(input)` | Creates a note (`title`, `body` Markdown, `category`, `pinned`, `archived`, `tags` <= 20 after trim/dedupe, `goalId`, `taskId`). |
| `updateNote(id, patch)` | Partial update; bumps `updated_at`; a no-op for an empty patch. Throws `NotFoundError` for a missing/foreign id. |
| `deleteNote(id)` | Deletes the note. Throws `NotFoundError` for a missing/foreign id. |

Notes carry no activity-log entries yet (the activity type vocabulary has no
note kinds); adding them is a small follow-up migration.

### Events service

`backend/services/events.service.ts`

| Function | Description |
|---|---|
| `fetchEvents(range?)` | The caller's events, soonest first. Optional inclusive `from`/`to` range on `start_time` for month/week/day reads. |
| `fetchEvent(id)` | One event, or `null`. |
| `createEvent(input)` | Creates an event (`title`, `description`, `category`, `startTime`, `endTime`, `allDay`). Inverted ranges throw `ValidationError`. |
| `updateEvent(id, patch)` | Partial update; checks the effective range; bumps `updated_at`. Throws `NotFoundError` for a missing/foreign id. |
| `deleteEvent(id)` | Deletes the event. Throws `NotFoundError` for a missing/foreign id. |
| `eventsOverlap(a, b)` / `findEventConflicts(candidate, events)` | Pure conflict helpers (spec Module 05): two timed events conflict on any overlap; all-day events are excluded by design. |

### Assistant service

`backend/services/assistant.service.ts` — persistence for the Personal AI
Assistant. The LLM key lives ONLY in the server route
(`frontend/app/api/assistant/chat/route.ts`), which verifies the caller's
Supabase session, gathers read-tool context through a token-scoped client,
and returns the assistant reply plus **proposed** actions.

| Function | Description |
|---|---|
| `fetchConversations()` / `createConversation(title?)` / `renameConversation` / `deleteConversation` | Thread management; delete cascades messages. |
| `fetchMessages(conversationId)` / `appendMessage(...)` | Ordered thread history; foreign conversations 404. |
| `fetchActions({status?})` / `createPendingActions(...)` | Proposed write actions with lifecycle state. |
| `decideAction(id, 'approved' \| 'rejected')` | User decision on a pending proposal (each action decided once). |
| `executeApprovedAction(id)` | Runs the approved action through the REAL service functions (createTask/createGoal/createMilestone/updateTask/createEvent), records the actual outcome as `executed` + result or `failed` + error (spec §13 steps 7–10). |
| `rejectAction(id)` | Marks a proposal rejected — nothing executes. |

AI configuration (server-side env only): `AI_PROVIDER` (`gemini` |
`openai` | `anthropic`; Gemini free tier works with `AI_MODEL=gemini-3.5-flash-lite`),
`AI_API_KEY`, `AI_MODEL`, optional `AI_BASE_URL`. Unset → the assistant
surfaces an honest `configuration_error`; nothing is faked.

### Activity log service

`backend/services/activity.service.ts`

| Function | Description |
|---|---|
| `fetchActivities()` | The caller's activity log, newest first. |
| `addActivityLog(input)` | Adds an entry (`type`, `entityType`, `entityId`, `title`, `description`). |

Services also log side effects internally (`goal_created`, `goal_completed`,
`task_completed`, `habit_completed`, `routine_completed`) on a best-effort
basis: a failed log entry never fails the operation that triggered it.

## Behaviour notes

### Status taxonomy (migration 7)

Goal statuses: `active` (displayed as "In Progress"), `not_started`,
`on_hold`, `completed`, `cancelled`, plus the repository's `archived`.
Task statuses: `todo`, `in_progress`, `completed`, `cancelled`.
Cancelled tasks are not actionable: they are excluded from pending/overdue
views (dashboard, tasks page, planner) and from linked-task goal progress
(numerator and denominator). The progress recalc auto-manages only the
`active` ↔ `completed` pair; every other goal status is user-managed.

- **Goal progress.** Milestone create/toggle/delete recalculates progress
  from the completion ratio. Status moves only between `active` and
  `completed` on progress; `archived` goals keep their status (progress still
  updates). Completing a goal this way logs `goal_completed`.
- **Streaks.** Daily habits expect every day from `startDate`. Weekly habits
  expect only their `targetDays`. Entries before `startDate` never count.
  The current streak tolerates today being uncompleted so far. The pure
  calculation lives in `backend/services/streaks.ts` (`calculateStreak`).
- **Deleting a goal never deletes tasks.** Tasks are kept with `goal_id`
  cleared, matching the foreign key (`ON DELETE SET NULL`). Deleting a parent
  task does delete its subtasks (`ON DELETE CASCADE`).
- **Routine activities.** `updateRoutine` replaces the activity set when
  `activities` is given. Individual add/update/delete/reorder functions exist
  for fine-grained edits.
- **Habit entries.** One entry per habit per day, enforced by a unique
  constraint; toggling upserts.
- **Timestamps.** Services set `updated_at` on updates; `created_at` is set
  by the database.

## Testing

```bash
npm test        # vitest: validation, mappers, streaks, mocked-Supabase service tests
```

Tests live in `backend/services/__tests__/`. The service test uses an
in-memory fake of the Supabase query builder, so no Supabase project or
network access is needed to run them. Every service has a test file —
`auth`, `goals`, `tasks`, `habits`, `routines`, `activity` — covering CRUD,
per-user ownership (another user's rows are invisible, not an error to
exploit), validation-before-write, not-found errors instead of silent
no-ops, and the side effects (milestone progress recalculation, activity
log entries, streaks). The live database is verified separately with
`backend/supabase/verify_setup.sql` (see [Database setup](#database-setup)).

### Database integration test (`npm run test:db`)

`scripts/db-integration-test.py` runs the whole SQL setup against a
throwaway PostgreSQL 16.2 (started by `pgserver` in a fresh temp
directory, deleted afterwards) — it never touches the live Supabase
project. It checks, in order:

1. `full_setup.sql` parses (pglast, 165 statements) and applies clean on
   a fresh database (auth stub: a real `auth.users` table plus `auth.uid()`
   reading `request.jwt.claims`, falling back to `app.current_user`; the
   `anon`/`authenticated` roles are created first, since the migrations
   grant policies to them).
2. `verify_setup.sql` reports 12/12 + TOTAL PASS.
3. Migration 5: `manual_progress` column exists (default 0, NOT NULL) with
   its CHECK 0–100, `avatar_url` is gone from `profiles`, and the
   progress → `manual_progress` backfill runs on first apply only
   (progress 60 → `manual_progress` 60; 101 and −1 rejected, 50 accepted).
4. Idempotency: re-running `full_setup.sql` applies clean, `verify_setup.sql`
   is 11/11 again, and the backfill is not clobbered.
5. RLS / constraint / cascade smoke (asserted on row counts, not
   exceptions — `psql` prints SQL errors but does not raise, so a rejected
   statement is proven by the count staying put): `anon` is blocked from
   all 14 tables; a second user reads 0 rows, cannot update/delete/insert-as
   the first user's rows, but can CRUD their own; the owner can CRUD their
   own rows; foreign keys are enforced (including `user_id` → `auth.users`);
   the `habit_entries (habit_id, date)` unique constraint and the
   `manual_progress`/`progress`/status CHECKs are enforced; deleting a
   parent task deletes its subtasks, deleting a goal deletes its milestones
   but keeps its tasks unlinked, deleting a habit/routine deletes its
   entries/activities, and deleting an `auth.users` row deletes all of
   that user's rows.

Prerequisites (one-time): Python 3 plus `pgserver` and `pglast` in a venv —
`python3 -m venv /tmp/pgvenv && /tmp/pgvenv/bin/pip install pgserver pglast`.
Run with the venv active (so `python3` is the venv python):

```bash
source /tmp/pgvenv/bin/activate && npm run test:db
```

Without `pgserver`/`pglast` the script exits 2 with the venv command above
instead of failing cryptically. Re-run it after any change to
`backend/supabase/`; the unit suite alone does not prove the database is
correct.

## Known limitations

- **Live end-to-end verification done.** The live Supabase project
  `gymyytopgilmepapfczk` was verified on 2026-11-26:
  `backend/supabase/verify_setup.sql` reports 12/12 + TOTAL PASS,
  and the owner confirmed the live sign-up → data-persists journey works
  in the app. Re-run `verify_setup.sql` after any future schema change;
  the unit suite alone does not prove the live database is correct.
- **Global data refresh.** Every mutation calls `notifyDataChanged()`,
  which bumps one global version, so every mounted `useAsyncResource`
  refetches — a single habit toggle re-fetches every mounted resource
  (on the Habits page: habits plus the layout's tasks; goals, routines
  and activity only refetch where their hooks are mounted). Accepted as a
  trade-off for a personal-scale app (a handful
  of small lists, one user); revisit with per-resource invalidation if
  lists grow or refetch traffic becomes noticeable.
- **Habits wired end to end.** The habits page loads each habit's entries
  (`fetchHabitEntries`) and computes frequency-aware streaks
  (`computeStreak`) when the page loads, so the monthly grid, today's
  check-in, and the streak badges all reflect real entries; the dashboard's
  "Today's Habits" card loads today's entry per habit the same way. Habit,
  task, goal, and routine edit dialogs are all wired to their update
  services (previously several Edit buttons opened a blank create dialog or
  did nothing).
- **Preferences are persisted and applied.** Theme, date format, time
  format, and week-start are stored on the profile
  (`updateCurrentUser`) and loaded on sign-in: the saved theme is applied
  to the app, the date/time formats drive `formatDateKey`/`formatTimeKey`
  defaults, and the planner's week view starts on the saved weekday.
- **No pagination.** List functions return all of the caller's rows.
  Accepted at personal scale; revisit (keyset pagination) if any list
  grows past a few hundred rows.
