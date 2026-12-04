/*
# Add task recurrence

1. Modified Tables
- `tasks`: new nullable `recurrence` column — 'daily' | 'weekly' |
  'monthly', NULL for one-off tasks. When a recurring task is completed,
  the service layer spawns the next occurrence (same fields, due date
  advanced by the rule, status 'todo'); this column only stores the rule.

2. Security
- None (no policy or grant changes; RLS unchanged).

3. Important Notes
- Existing tasks default to NULL (one-off) — backwards compatible.
- The spawn logic lives in tasks.service.ts so it runs inside the same
  permission context and is unit-testable; the DB stores no triggers.
*/

ALTER TABLE tasks ADD COLUMN IF NOT EXISTS recurrence text
  DEFAULT NULL
  CHECK (recurrence IN ('daily', 'weekly', 'monthly'));

COMMENT ON COLUMN tasks.recurrence IS
  'Recurrence rule; the next occurrence is spawned by the service on completion. NULL = one-off';

NOTIFY pgrst, 'reload schema';
