/*
# Create habits, routines, activity logs and profiles

Adds the tables the services need beyond goals and tasks.

1. New Tables
- `profiles`: one row per user (id = auth.users id) with display name,
  email, bio and display preferences.
- `habits`: habits to track, with a daily/weekly frequency and, for weekly
  habits, the target weekdays (0 = Sunday).
- `habit_entries`: one check-in per habit per day. A unique constraint on
  (habit_id, date) makes toggling an upsert instead of a duplicate.
- `routines`: named routines (e.g. Morning Routine).
- `routine_activities`: ordered steps inside a routine.
- `activity_logs`: the activity feed (goal created/completed, task
  completed, habit completed, routine completed).

2. Security
- Row level security is enabled on all tables. Only the `authenticated`
  role is granted access, and policies restrict every row to its owner
  (`auth.uid() = user_id`, or `auth.uid() = id` for profiles).
- Supabase's default privileges grant ALL on every new table in the public
  schema to `anon` (and `authenticated`), so these six tables would
  otherwise carry 7 anon grants each. They are revoked below, mirroring
  migration 2's REVOKE ALL for goals, milestones and tasks.
- Every domain table carries `user_id` referencing `auth.users(id)`; deleting
  a user removes their rows (ON DELETE CASCADE).

3. Important Notes
- Enum-like columns use CHECK constraints so invalid values are rejected by
  the database, matching the Zod validation in the services.
- Deleting a habit removes its entries; deleting a routine removes its
  activities; deleting a goal still removes its milestones and unlinks its
  tasks (see the first migration).
- Indexes cover the common lookups: rows by owner, entries by habit,
  activities by routine, logs by owner and time.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254),
  avatar_url text,
  bio text CHECK (bio IS NULL OR char_length(bio) <= 500),
  theme text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  date_format text NOT NULL DEFAULT 'MMM d, yyyy' CHECK (char_length(date_format) BETWEEN 1 AND 20),
  time_format text NOT NULL DEFAULT '12' CHECK (char_length(time_format) BETWEEN 1 AND 20),
  week_starts_on smallint NOT NULL DEFAULT 1 CHECK (week_starts_on IN (0, 1)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  category text NOT NULL DEFAULT 'General' CHECK (char_length(category) BETWEEN 1 AND 50),
  frequency text NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekly')),
  target_days integer[] NOT NULL DEFAULT '{}' CHECK (target_days <@ ARRAY[0, 1, 2, 3, 4, 5, 6]),
  start_date date NOT NULL,
  reminder_preference boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS habit_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  habit_id uuid NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  date date NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (habit_id, date)
);

CREATE TABLE IF NOT EXISTS routines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS routine_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  routine_id uuid NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  duration_minutes integer NOT NULL DEFAULT 0 CHECK (duration_minutes BETWEEN 0 AND 1440),
  "order" integer NOT NULL DEFAULT 1 CHECK ("order" >= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('goal_created', 'goal_completed', 'task_created', 'task_completed', 'habit_completed', 'routine_completed')),
  entity_type text NOT NULL CHECK (entity_type IN ('goal', 'task', 'habit', 'routine')),
  entity_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS habits_user_id_idx ON habits (user_id);
CREATE INDEX IF NOT EXISTS habits_user_active_idx ON habits (user_id, active);
CREATE INDEX IF NOT EXISTS habit_entries_habit_id_idx ON habit_entries (habit_id);
CREATE INDEX IF NOT EXISTS habit_entries_user_id_idx ON habit_entries (user_id);
CREATE INDEX IF NOT EXISTS routines_user_id_idx ON routines (user_id);
CREATE INDEX IF NOT EXISTS routine_activities_routine_id_idx ON routine_activities (routine_id);
CREATE INDEX IF NOT EXISTS routine_activities_user_id_idx ON routine_activities (user_id);
CREATE INDEX IF NOT EXISTS activity_logs_user_created_idx ON activity_logs (user_id, created_at DESC);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE habit_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE routine_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON habits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON habit_entries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON routines TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON routine_activities TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON activity_logs TO authenticated;

-- Supabase's default privileges grant ALL on new tables to anon; without
-- these revokes each table below would carry 7 anon grants (SELECT,
-- INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER). RLS would still
-- block anon (no anon policy exists), but least privilege says revoke.
-- Mirrors migration 2, which revokes anon on goals/milestones/tasks.
REVOKE ALL ON profiles FROM anon;
REVOKE ALL ON habits FROM anon;
REVOKE ALL ON habit_entries FROM anon;
REVOKE ALL ON routines FROM anon;
REVOKE ALL ON routine_activities FROM anon;
REVOKE ALL ON activity_logs FROM anon;

DROP POLICY IF EXISTS "own_select_profiles" ON profiles;
CREATE POLICY "own_select_profiles" ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);
DROP POLICY IF EXISTS "own_insert_profiles" ON profiles;
CREATE POLICY "own_insert_profiles" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "own_update_profiles" ON profiles;
CREATE POLICY "own_update_profiles" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "own_delete_profiles" ON profiles;
CREATE POLICY "own_delete_profiles" ON profiles FOR DELETE TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "own_select_habits" ON habits;
CREATE POLICY "own_select_habits" ON habits FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_habits" ON habits;
CREATE POLICY "own_insert_habits" ON habits FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_habits" ON habits;
CREATE POLICY "own_update_habits" ON habits FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_habits" ON habits;
CREATE POLICY "own_delete_habits" ON habits FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_habit_entries" ON habit_entries;
CREATE POLICY "own_select_habit_entries" ON habit_entries FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_habit_entries" ON habit_entries;
CREATE POLICY "own_insert_habit_entries" ON habit_entries FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_habit_entries" ON habit_entries;
CREATE POLICY "own_update_habit_entries" ON habit_entries FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_habit_entries" ON habit_entries;
CREATE POLICY "own_delete_habit_entries" ON habit_entries FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_routines" ON routines;
CREATE POLICY "own_select_routines" ON routines FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_routines" ON routines;
CREATE POLICY "own_insert_routines" ON routines FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_routines" ON routines;
CREATE POLICY "own_update_routines" ON routines FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_routines" ON routines;
CREATE POLICY "own_delete_routines" ON routines FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_routine_activities" ON routine_activities;
CREATE POLICY "own_select_routine_activities" ON routine_activities FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_routine_activities" ON routine_activities;
CREATE POLICY "own_insert_routine_activities" ON routine_activities FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_routine_activities" ON routine_activities;
CREATE POLICY "own_update_routine_activities" ON routine_activities FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_routine_activities" ON routine_activities;
CREATE POLICY "own_delete_routine_activities" ON routine_activities FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_activity_logs" ON activity_logs;
CREATE POLICY "own_select_activity_logs" ON activity_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_activity_logs" ON activity_logs;
CREATE POLICY "own_insert_activity_logs" ON activity_logs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_activity_logs" ON activity_logs;
CREATE POLICY "own_update_activity_logs" ON activity_logs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_activity_logs" ON activity_logs;
CREATE POLICY "own_delete_activity_logs" ON activity_logs FOR DELETE TO authenticated USING (auth.uid() = user_id);
