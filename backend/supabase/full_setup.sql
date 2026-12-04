-- Orb-OS-01 — one-shot database setup for a fresh Supabase project.
--
-- HOW TO RUN (manual paste — only needed when `supabase db push` is not
-- available on your machine):
--   1. Open your Supabase project -> SQL Editor -> New query.
--   2. Paste this ENTIRE file and click Run.
--   3. The script ends with NOTIFY pgrst, 'reload schema', so the API
--      picks up the new tables immediately.
--
-- WHAT IT DOES: applies the five migrations in order:
--   1. 20261109131232_create_goals_tasks_schema.sql
--      goals, goal_milestones, tasks (RLS on, but wide-open anon policies).
--   2. 20261122120000_add_user_scoping.sql
--      adds user_id to those three tables, revokes the anon grants and
--      replaces the anon policies with per-user (auth.uid() = user_id)
--      policies for the authenticated role.
--   3. 20261122120001_create_habits_routines_activity_profiles.sql
--      profiles, habits, habit_entries, routines, routine_activities,
--      activity_logs — all owner-scoped with RLS from the start.
--   4. 20261127120000_drop_avatar_url.sql
--      drops the unused avatar_url column from profiles (M17: no Storage
--      bucket exists and no UI ever set it).
--   5. 20261127120001_add_manual_progress.sql
--      stores the user's manual goal progress in its own column (M2: the
--      manual fallback must survive derived recalcs that overwrite progress).
--
-- WARNING: run the whole file. Never run migration 1 on its own — it
-- grants anon full CRUD, and only migration 2 takes that away.
-- Re-running this file is safe: every CREATE uses IF NOT EXISTS and every
-- policy is dropped before it is created. (Migration 2 adds user_id as
-- NOT NULL, so it assumes the tables hold no rows yet — true for a fresh
-- project. Delete any hand-inserted rows first if that is not the case.)
--
-- Tables created (9): goals, goal_milestones, tasks, profiles, habits,
-- habit_entries, routines, routine_activities, activity_logs.

/*
# Create goals, milestones and tasks

Adds the core planning tables for the personal management app.

1. New Tables
- `goals`: long-term goals with title, description, category, priority, status, start and target dates, and a progress percentage (0-100).
- `goal_milestones`: ordered checkpoints that belong to a goal. Each has a completion flag and optional due date.
- `tasks`: daily work items with status, priority, optional due date and time, category, optional link to a goal, and optional parent task so tasks can have subtasks.

2. Modified Tables
- None.

3. Security
- Row level security is enabled on all three tables.
- The app has no sign-in screen, so policies target `anon` and `authenticated` and allow full CRUD on the data. Data is shared by everyone who can reach the app.
- Table grants are given only for the verbs the app uses.

4. Important Notes
- Enum-like columns use CHECK constraints so invalid values are rejected by the database.
- Deleting a goal removes its milestones and unlinks its tasks (tasks are kept).
- Deleting a parent task removes its subtasks.
- Indexes cover the common lookups: tasks by due date, goal, and parent; milestones by goal.
*/

CREATE TABLE IF NOT EXISTS goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'other' CHECK (category IN ('academic', 'career', 'personal_development', 'health_fitness', 'financial', 'other')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  start_date date,
  target_date date,
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS goal_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  completed boolean NOT NULL DEFAULT false,
  due_date date,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'completed')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  category text NOT NULL DEFAULT 'General' CHECK (char_length(category) BETWEEN 1 AND 50),
  due_date date,
  due_time time,
  goal_id uuid REFERENCES goals(id) ON DELETE SET NULL,
  parent_task_id uuid REFERENCES tasks(id) ON DELETE CASCADE,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tasks_due_date_idx ON tasks (due_date);
CREATE INDEX IF NOT EXISTS tasks_goal_id_idx ON tasks (goal_id);
CREATE INDEX IF NOT EXISTS tasks_parent_task_id_idx ON tasks (parent_task_id);
CREATE INDEX IF NOT EXISTS goal_milestones_goal_id_idx ON goal_milestones (goal_id);

ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE goal_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON goals TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON goal_milestones TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON tasks TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_goals" ON goals;
CREATE POLICY "anon_select_goals" ON goals FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_goals" ON goals;
CREATE POLICY "anon_insert_goals" ON goals FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_goals" ON goals;
CREATE POLICY "anon_update_goals" ON goals FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_goals" ON goals;
CREATE POLICY "anon_delete_goals" ON goals FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_goal_milestones" ON goal_milestones;
CREATE POLICY "anon_select_goal_milestones" ON goal_milestones FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_goal_milestones" ON goal_milestones;
CREATE POLICY "anon_insert_goal_milestones" ON goal_milestones FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_goal_milestones" ON goal_milestones;
CREATE POLICY "anon_update_goal_milestones" ON goal_milestones FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_goal_milestones" ON goal_milestones;
CREATE POLICY "anon_delete_goal_milestones" ON goal_milestones FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_select_tasks" ON tasks;
CREATE POLICY "anon_select_tasks" ON tasks FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_tasks" ON tasks;
CREATE POLICY "anon_insert_tasks" ON tasks FOR INSERT TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_tasks" ON tasks;
CREATE POLICY "anon_update_tasks" ON tasks FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_tasks" ON tasks;
CREATE POLICY "anon_delete_tasks" ON tasks FOR DELETE TO anon, authenticated USING (true);

-- ------------------------------------------------------------------
-- Migration 2: scope goals, milestones and tasks to their owner
-- ------------------------------------------------------------------
/*
# Scope goals, milestones and tasks to their owner

Every row gets an owner, and row level security stops anyone but the owner
from reading or changing it. This replaces the original wide-open policies
that let the `anon` role run full CRUD on everybody's data.

1. Modified Tables
- `goals`, `goal_milestones`, `tasks`: new `user_id` column referencing
  `auth.users(id)`. Deleting a user removes their rows (ON DELETE CASCADE).

2. Security
- The `anon_*` policies are dropped and the `anon` grants revoked.
- New policies allow only the `authenticated` role, and only rows where
  `auth.uid() = user_id`.
- Indexes cover the new `user_id` lookups.

3. Important Notes
- The `user_id` columns are added NOT NULL. This is safe because the app
  never wrote to Supabase before this change, so the tables are empty. If
  rows were ever inserted by hand, delete them before applying this
  migration or backfill their `user_id` first.
*/

ALTER TABLE goals
  ADD COLUMN IF NOT EXISTS user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE goal_milestones
  ADD COLUMN IF NOT EXISTS user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS goals_user_id_idx ON goals (user_id);
CREATE INDEX IF NOT EXISTS goal_milestones_user_id_idx ON goal_milestones (user_id);
CREATE INDEX IF NOT EXISTS tasks_user_id_idx ON tasks (user_id);

REVOKE ALL ON goals FROM anon;
REVOKE ALL ON goal_milestones FROM anon;
REVOKE ALL ON tasks FROM anon;

DROP POLICY IF EXISTS "anon_select_goals" ON goals;
DROP POLICY IF EXISTS "anon_insert_goals" ON goals;
DROP POLICY IF EXISTS "anon_update_goals" ON goals;
DROP POLICY IF EXISTS "anon_delete_goals" ON goals;
DROP POLICY IF EXISTS "own_select_goals" ON goals;
CREATE POLICY "own_select_goals" ON goals FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_goals" ON goals;
CREATE POLICY "own_insert_goals" ON goals FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_goals" ON goals;
CREATE POLICY "own_update_goals" ON goals FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_goals" ON goals;
CREATE POLICY "own_delete_goals" ON goals FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "anon_select_goal_milestones" ON goal_milestones;
DROP POLICY IF EXISTS "anon_insert_goal_milestones" ON goal_milestones;
DROP POLICY IF EXISTS "anon_update_goal_milestones" ON goal_milestones;
DROP POLICY IF EXISTS "anon_delete_goal_milestones" ON goal_milestones;
DROP POLICY IF EXISTS "own_select_goal_milestones" ON goal_milestones;
CREATE POLICY "own_select_goal_milestones" ON goal_milestones FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_goal_milestones" ON goal_milestones;
CREATE POLICY "own_insert_goal_milestones" ON goal_milestones FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_goal_milestones" ON goal_milestones;
CREATE POLICY "own_update_goal_milestones" ON goal_milestones FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_goal_milestones" ON goal_milestones;
CREATE POLICY "own_delete_goal_milestones" ON goal_milestones FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "anon_select_tasks" ON tasks;
DROP POLICY IF EXISTS "anon_insert_tasks" ON tasks;
DROP POLICY IF EXISTS "anon_update_tasks" ON tasks;
DROP POLICY IF EXISTS "anon_delete_tasks" ON tasks;
DROP POLICY IF EXISTS "own_select_tasks" ON tasks;
CREATE POLICY "own_select_tasks" ON tasks FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_tasks" ON tasks;
CREATE POLICY "own_insert_tasks" ON tasks FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_tasks" ON tasks;
CREATE POLICY "own_update_tasks" ON tasks FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_tasks" ON tasks;
CREATE POLICY "own_delete_tasks" ON tasks FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- ------------------------------------------------------------------
-- Migration 3: habits, routines, activity logs and profiles
-- ------------------------------------------------------------------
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

-- ------------------------------------------------------------------
-- Migration 4: drop the unused avatar_url column from profiles (M17)
-- ------------------------------------------------------------------
/*
# Drop the unused avatar_url column from profiles (M17)

`avatar_url` existed in the schema, the `Profile` type and
`updateCurrentUser`, but no UI ever set it and no Supabase Storage bucket
exists for uploads, so it was dead surface in the contract. Removing the
column keeps the database honest about what the app supports.

- Apply to the live project in the SQL Editor (or `supabase db push`) for
  the drop to take effect there; re-running is safe (`IF EXISTS`).
- Avatar support can be re-added later together with a Storage bucket and
  an upload UI — until then the app renders initials only.
*/

ALTER TABLE public.profiles DROP COLUMN IF EXISTS avatar_url;

-- ------------------------------------------------------------------
-- Migration 5: store the user's manual goal progress separately (M2)
-- ------------------------------------------------------------------
/*
# Store the user's manual goal progress separately (M2)

The single progress rule is milestones-% -> linked-task-% -> manual, but
the manual value lived in the same `progress` column that derived recalcs
overwrite — so deleting the last milestone destroyed the manual value it
was supposed to fall back to. `manual_progress` keeps the user's own
setting; `progress` keeps the current display value (derived when
milestones or linked tasks exist, otherwise the manual value).

- The DO block makes this a no-op on re-run: the column is only added (and
  backfilled from `progress`) the first time it is applied.
- Apply to the live project in the SQL Editor (or `supabase db push`) for
  the column to exist there.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'goals' AND column_name = 'manual_progress'
  ) THEN
    ALTER TABLE public.goals ADD COLUMN manual_progress integer NOT NULL DEFAULT 0 CHECK (manual_progress >= 0 AND manual_progress <= 100);
    UPDATE public.goals SET manual_progress = progress;
  END IF;
END $$;

-- Tell PostgREST to reload its schema cache so the new tables are
-- visible to the API right away (otherwise you get PGRST205 until
-- the cache refreshes on its own).
NOTIFY pgrst, 'reload schema';


-- ============================================================
-- MIGRATION 6 (20261204120000_create_notes.sql)
-- ============================================================

/*
# Create notes

Adds the personal notes table (spec Module 08 — Personal Notes & Knowledge).

1. New Tables
- `notes`: personal notes with a title, a Markdown body, a free-form
  category, pinned and archived flags, a tags text array (search/filter),
  and optional links to a goal or a task.

2. Security
- Row level security is enabled. Only `authenticated` is granted access
  and every policy restricts each row to its owner (`auth.uid() = user_id`).
- `anon` grants are revoked (Supabase's default privileges would grant ALL).

3. Important Notes
- Deleting a goal or task NULLs the note's link (`ON DELETE SET NULL`) —
  the note itself is kept.
- Tag count (<= 20) is enforced by CHECK; per-tag length is enforced by the
  zod schema in backend/lib/validation.ts.
- A GIN index on `tags` supports tag filters.
*/

CREATE TABLE IF NOT EXISTS notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 50000),
  category text NOT NULL DEFAULT 'General' CHECK (char_length(category) BETWEEN 1 AND 50),
  pinned boolean NOT NULL DEFAULT false,
  archived boolean NOT NULL DEFAULT false,
  tags text[] NOT NULL DEFAULT '{}' CHECK (array_length(tags, 1) IS NULL OR array_length(tags, 1) <= 20),
  goal_id uuid REFERENCES goals(id) ON DELETE SET NULL,
  task_id uuid REFERENCES tasks(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notes_user_id_idx ON notes (user_id);
-- Default list order: pinned first, then most recently edited.
CREATE INDEX IF NOT EXISTS notes_user_updated_idx ON notes (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS notes_goal_id_idx ON notes (goal_id);
CREATE INDEX IF NOT EXISTS notes_task_id_idx ON notes (task_id);
CREATE INDEX IF NOT EXISTS notes_tags_idx ON notes USING GIN (tags);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON notes TO authenticated;

-- Supabase's default privileges grant ALL on new public tables to anon;
-- revoke to match migrations 2 and 3 (least privilege).
REVOKE ALL ON notes FROM anon;

DROP POLICY IF EXISTS "own_select_notes" ON notes;
CREATE POLICY "own_select_notes" ON notes FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_notes" ON notes;
CREATE POLICY "own_insert_notes" ON notes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_notes" ON notes;
CREATE POLICY "own_update_notes" ON notes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_notes" ON notes;
CREATE POLICY "own_delete_notes" ON notes FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Tell PostgREST to reload its schema cache so the new table is
-- visible to the API right away (otherwise you get PGRST205 until
-- the cache refreshes on its own).
NOTIFY pgrst, 'reload schema';


-- ============================================================
-- MIGRATION 7 (20261204120100_align_status_taxonomy.sql)
-- ============================================================

/*
# Align goal/task status taxonomy with the spec (D4, partial)

- goals.status gains 'not_started', 'on_hold', 'cancelled' ('active'
  remains the stored "In Progress" value; 'archived' stays).
- tasks.status gains 'cancelled'.
- Pure widening: existing rows stay valid, no backfill. The app excludes
  cancelled tasks from pending/overdue views and linked-task progress,
  and treats goal statuses other than active/completed as user-managed.
*/

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.goals'::regclass AND conname = 'goals_status_check'
  ) THEN
    ALTER TABLE public.goals DROP CONSTRAINT goals_status_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.goals'::regclass AND conname = 'goals_status_taxonomy_check'
  ) THEN
    ALTER TABLE public.goals ADD CONSTRAINT goals_status_taxonomy_check
      CHECK (status IN ('active', 'not_started', 'on_hold', 'completed', 'cancelled', 'archived'));
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass AND conname = 'tasks_status_check'
  ) THEN
    ALTER TABLE public.tasks DROP CONSTRAINT tasks_status_check;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass AND conname = 'tasks_status_taxonomy_check'
  ) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_taxonomy_check
      CHECK (status IN ('todo', 'in_progress', 'completed', 'cancelled'));
  END IF;
END $$;


-- ============================================================
-- MIGRATION 8 (20261204120200_create_calendar_events.sql)
-- ============================================================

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


-- ============================================================
-- MIGRATION 9 (20261204120300_create_ai_assistant_tables.sql)
-- ============================================================

/*
# Create AI assistant tables

Adds the persistence for the Personal AI Assistant (spec Module 11 and
§13): conversations, messages, and approval-gated actions.

1. New Tables
- `ai_conversations`: one chat thread per user (title + timestamps).
- `ai_messages`: messages in a conversation (role: user | assistant |
  system | tool). `tool_context` holds a compact snapshot of the read-tool
  results the assistant answered from (for auditability); `actions` holds
  the proposed write actions attached to an assistant message (denormalized
  preview; the authoritative state lives in ai_actions).
- `ai_actions`: proposed write actions (create/update task, goal,
  milestone, event). Lifecycle: pending -> approved | rejected; approved ->
  executed | failed. `arguments` stores the validated tool arguments,
  `result` stores the actual service outcome (or error) — the execution log
  required by spec §13 ("Verify the result. Report the actual outcome").

2. Modified Tables
- None.

3. Security
- Row level security is enabled. Only `authenticated` is granted access
  and every policy restricts each row to its owner (`auth.uid() = user_id`),
  mirroring migrations 3/6/8. `anon` grants are revoked.
- Deleting a conversation cascades to its messages. Actions are kept for
  audit even if their conversation is deleted (conversation_id SET NULL
  on ai_actions is NOT used — actions reference conversations with
  ON DELETE CASCADE to keep user data deletable; the activity log and the
  action's own row remain the audit trail while the user keeps them).

4. Important Notes
- The role CHECK constrains messages to the four roles the orchestrator
  uses. The status CHECK constrains the action lifecycle.
- Indexes: messages by conversation, actions by user + status (the
  assistant's pending-actions list), actions by message.
- Re-running this file is safe (IF NOT EXISTS / DROP POLICY IF EXISTS).
*/

CREATE TABLE IF NOT EXISTS ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New conversation' CHECK (char_length(title) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system', 'tool')),
  content text NOT NULL CHECK (char_length(content) <= 20000),
  tool_context jsonb,
  actions jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES ai_conversations(id) ON DELETE CASCADE,
  message_id uuid REFERENCES ai_messages(id) ON DELETE SET NULL,
  tool_name text NOT NULL CHECK (tool_name IN (
    'create_task', 'create_goal', 'create_milestone', 'update_task', 'create_calendar_event'
  )),
  arguments jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'executed', 'failed')),
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_conversations_user_id_idx ON ai_conversations (user_id);
CREATE INDEX IF NOT EXISTS ai_messages_conversation_idx ON ai_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS ai_messages_user_idx ON ai_messages (user_id);
CREATE INDEX IF NOT EXISTS ai_actions_user_status_idx ON ai_actions (user_id, status);
CREATE INDEX IF NOT EXISTS ai_actions_message_idx ON ai_actions (message_id);

ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_actions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON ai_conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_actions TO authenticated;

-- Supabase's default privileges grant ALL on new public tables to anon;
-- revoke to match migrations 2, 3, 6 and 8 (least privilege).
REVOKE ALL ON ai_conversations FROM anon;
REVOKE ALL ON ai_messages FROM anon;
REVOKE ALL ON ai_actions FROM anon;

DROP POLICY IF EXISTS "own_select_ai_conversations" ON ai_conversations;
CREATE POLICY "own_select_ai_conversations" ON ai_conversations FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_ai_conversations" ON ai_conversations;
CREATE POLICY "own_insert_ai_conversations" ON ai_conversations FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_ai_conversations" ON ai_conversations;
CREATE POLICY "own_update_ai_conversations" ON ai_conversations FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_ai_conversations" ON ai_conversations;
CREATE POLICY "own_delete_ai_conversations" ON ai_conversations FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_ai_messages" ON ai_messages;
CREATE POLICY "own_select_ai_messages" ON ai_messages FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_ai_messages" ON ai_messages;
CREATE POLICY "own_insert_ai_messages" ON ai_messages FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_ai_messages" ON ai_messages;
CREATE POLICY "own_update_ai_messages" ON ai_messages FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_ai_messages" ON ai_messages;
CREATE POLICY "own_delete_ai_messages" ON ai_messages FOR DELETE TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_select_ai_actions" ON ai_actions;
CREATE POLICY "own_select_ai_actions" ON ai_actions FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_ai_actions" ON ai_actions;
CREATE POLICY "own_insert_ai_actions" ON ai_actions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_ai_actions" ON ai_actions;
CREATE POLICY "own_update_ai_actions" ON ai_actions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_ai_actions" ON ai_actions;
CREATE POLICY "own_delete_ai_actions" ON ai_actions FOR DELETE TO authenticated USING (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';


-- ============================================================
-- MIGRATION 10 (20261204120400_allow_custom_habit_frequency.sql)
-- ============================================================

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


-- ============================================================
-- MIGRATION 11 (20261204120500_add_task_recurrence.sql)
-- ============================================================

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
