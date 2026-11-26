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
