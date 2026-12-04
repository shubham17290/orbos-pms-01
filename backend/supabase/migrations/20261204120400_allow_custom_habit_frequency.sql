/*
# Allow custom habit frequency

1. Modified Tables
- `habits`: the `frequency` CHECK now accepts 'custom' in addition to
  'daily' and 'weekly'. A custom habit uses the existing `target_days`
  integer[] column (weekday indices, 0 = Sunday) as its specific days —
  no new column, no data migration. Streaks, consistency and the
  day-checklist treat a custom habit's expected days exactly like a
  weekly habit's target days (spec: streaks must handle custom
  frequency correctly).

2. Security
- None (no policy or grant changes).

3. Important Notes
- Existing rows keep their current values; the widened CHECK is
  backwards compatible. Re-running is safe (the DROP is guarded).
*/

ALTER TABLE habits DROP CONSTRAINT IF EXISTS habits_frequency_check;
ALTER TABLE habits ADD CONSTRAINT habits_frequency_check
  CHECK (frequency IN ('daily', 'weekly', 'custom'));

COMMENT ON CONSTRAINT habits_frequency_check ON habits IS
  'daily: every day; weekly/custom: only target_days weekday indices (0=Sunday)';

NOTIFY pgrst, 'reload schema';
