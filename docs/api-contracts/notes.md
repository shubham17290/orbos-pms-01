# API contract — Notes

Part of the D1 decision (keep the Supabase service layer, document REST
contracts): these are the **transport-level contracts** the service functions
already implement. A future NestJS gateway (or any Orb OS sibling project)
must honor these shapes; the frontend currently calls the functions directly
(`@backend/services/notes.service`) through the `@backend/*` alias — no HTTP
layer exists yet, and none is faked.

All routes are versioned `/api/v1`, authenticated by the caller's session
(in the current implementation: Supabase Auth, `auth.uid()` enforced by RLS
as the authorization boundary). Input validation mirrors
`backend/lib/validation.ts` (`noteInputSchema` / `notePatchSchema`); error
bodies use the typed `ApiError` codes from `backend/lib/errors.ts`
(`validation_error`, `not_found`, `unauthenticated`, `database_error`,
`configuration_error`, `unknown_error`).

## Note resource

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | stable identifier |
| `title` | string | 1–200 chars |
| `body` | string | Markdown, ≤ 50,000 chars |
| `category` | string | 1–50 chars, default `General` |
| `pinned` | boolean | pinned notes sort first |
| `archived` | boolean | archived notes are hidden by default |
| `tags` | string[] | ≤ 20 tags, each ≤ 32 chars after trim, case-insensitive dedupe |
| `goalId` | uuid \| null | link to a goal (cleared when the goal is deleted) |
| `taskId` | uuid \| null | link to a task (cleared when the task is deleted) |
| `createdAt` / `updatedAt` | RFC 3339 timestamps | UTC |

## Endpoints (contract)

| Method & path | Service function | Notes |
|---|---|---|
| `GET /api/v1/notes` | `fetchNotes(options)` | Query params: `archived` (`true`/`false`; absent = all), `search`, `tag`, `category`, `goalId`, `taskId`. Ordered `pinned DESC, updated_at DESC`. `search` matches title or body case-insensitively; the term is sanitized against PostgREST `or=` syntax. |
| `GET /api/v1/notes/:id` | `fetchNote(id)` | `404` when missing or owned by someone else; `400` for a malformed uuid. |
| `POST /api/v1/notes` | `createNote(input)` | `422` with field issues on validation failure. Returns the created note. |
| `PATCH /api/v1/notes/:id` | `updateNote(id, patch)` | Partial update; bumps `updated_at`. Empty patch is a no-op (still `204`). `404` for missing/foreign id. |
| `DELETE /api/v1/notes/:id` | `deleteNote(id)` | `204`. `404` for missing/foreign id. |

(No batch/bulk endpoints yet; none are faked.)

## Ownership & isolation

- Every query is scoped by the authenticated `user_id`; RLS enforces the
  same constraint at the database, so a second user reads 0 of your notes
  and cannot update, delete, or insert-as you (verified by the service test
  suite's cross-user cases and the DB integration harness pattern).
- `verify_setup.sql` (12 checks) must be PASS before real data is stored.

## Known limitations

- Note CRUD does not write `activity_logs` entries yet (the activity type
  vocabulary has no note kinds); a small follow-up migration can add them.
- No note→event links yet (`calendar_events` arrives with the Calendar
  events module).
- No server-side pagination on `fetchNotes`; personal-scale lists are fine,
  add `range()` paging if note counts grow large.
