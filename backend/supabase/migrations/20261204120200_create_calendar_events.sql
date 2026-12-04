/*
# Create calendar events

Adds the calendar events table (spec Module 06 — Calendar Management:
event CRUD, start/end time, all-day events, categories).

1. New Tables
- `calendar_events`: personal events with a title, description, free-form
  category, UTC start/end timestamps and an all-day flag. All-day events
  store their day bounds in `start_time`/`end_time` (00:00 / 23:59:59 of
  the user's day); the `all_day` flag drives display and is excluded from
  conflict detection (an all-day block does not collide with timed events).

2. Modified Tables
- None.

3. Security
- Row level security is enabled. Only `authenticated` is granted access
  and every policy restricts each row to its owner (`auth.uid() = user_id`),
  mirroring migrations 3 and 6. `anon` grants are revoked (Supabase's
  default privileges would grant ALL).

4. Important Notes
- `end_time >= start_time` is enforced by CHECK; the service layer rejects
  inverted ranges with a readable error before the database ever sees one.
- Index on (user_id, start_time) serves the calendar's month-range reads.
- Re-running this file is safe (IF NOT EXISTS / DROP POLICY IF EXISTS).
*/

CREATE TABLE IF NOT EXISTS calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  category text NOT NULL DEFAULT 'General' CHECK (char_length(category) BETWEEN 1 AND 50),
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  all_day boolean NOT NULL DEFAULT false,
  CONSTRAINT calendar_events_time_order_check CHECK (end_time >= start_time),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS calendar_events_user_id_idx ON calendar_events (user_id);
CREATE INDEX IF NOT EXISTS calendar_events_user_start_idx ON calendar_events (user_id, start_time);

ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON calendar_events TO authenticated;

-- See the security note above: Supabase grants ALL on new public tables to
-- anon by default; revoke to match migrations 2, 3 and 6 (least privilege).
REVOKE ALL ON calendar_events FROM anon;

DROP POLICY IF EXISTS "own_select_calendar_events" ON calendar_events;
CREATE POLICY "own_select_calendar_events" ON calendar_events FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_calendar_events" ON calendar_events;
CREATE POLICY "own_insert_calendar_events" ON calendar_events FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_calendar_events" ON calendar_events;
CREATE POLICY "own_update_calendar_events" ON calendar_events FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_calendar_events" ON calendar_events;
CREATE POLICY "own_delete_calendar_events" ON calendar_events FOR DELETE TO authenticated USING (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
