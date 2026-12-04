# API contract — Calendar events

Part of the D1 decision (keep the Supabase service layer, document REST
contracts): these are the **transport-level contracts** the service functions
already implement. A future NestJS gateway (or any Orb OS sibling project)
must honor these shapes; the frontend currently calls the functions directly
(`@backend/services/events.service`) through the `@backend/*` alias — no HTTP
layer exists yet, and none is faked.

All routes are versioned `/api/v1`, authenticated by the caller's session
(Supabase Auth; `auth.uid()` enforced by RLS as the authorization boundary).
Input validation mirrors `backend/lib/validation.ts` (`eventInputSchema` /
`eventPatchSchema`); error bodies use the typed `ApiError` codes from
`backend/lib/errors.ts`.

## Event resource

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | stable identifier |
| `title` | string | 1–200 chars |
| `description` | string | ≤ 2000 chars, default `''` |
| `category` | string | 1–50 chars, default `General` |
| `startTime` | RFC 3339 timestamp | all-day events store their day's 00:00 bound here |
| `endTime` | RFC 3339 timestamp | must be ≥ `startTime` (DB CHECK `calendar_events_time_order_check`); all-day events store 23:59:59 |
| `allDay` | boolean | default `false`; all-day events are excluded from conflict detection |
| `createdAt` / `updatedAt` | RFC 3339 timestamps | UTC |

## Endpoints (contract)

| Method & path | Service function | Notes |
|---|---|---|
| `GET /api/v1/events` | `fetchEvents()` | All of the caller's events, ordered `start_time ASC`. |
| `GET /api/v1/events/:id` | `fetchEvent(id)` | `404` when missing or owned by someone else; `400` for a malformed uuid. |
| `POST /api/v1/events` | `createEvent(input)` | `422` with field issues on validation failure. `409`-shaped conflict info is available via `findEventConflicts` (the UI surfaces it as a non-blocking warning — an intentional overlap is allowed). |
| `PATCH /api/v1/events/:id` | `updateEvent(id, patch)` | Partial update; bumps `updated_at`. `404` for missing/foreign id; `422` when the patch breaks the end ≥ start rule. |
| `DELETE /api/v1/events/:id` | `deleteEvent(id)` | `204`. `404` for missing/foreign id. |
| `GET /api/v1/events/conflicts?start=…&end=…&excludeId=…` | `findEventConflicts(start, end, excludeId?)` | Returns overlapping timed events used by the create/edit dialog's live warning. All-day events never conflict. |

## Conflict semantics

Two **timed** events conflict when `a.startTime < b.endTime AND
b.startTime < a.endTime` (half-open interval overlap, matching the calendar
UI's day grid). Overlaps are permitted by design — the UI warns with the
colliding events' titles and local time ranges and lets the user save
anyway; the DB stores no exclusion constraint.

## DB table

`calendar_events` (migration 8): RLS owner policies (`own_*`), grants to
`authenticated` only (anon revoked), indexes on `user_id` and
`(user_id, start_time)`, CHECKs on title/description/category lengths and
`end_time >= start_time`.
