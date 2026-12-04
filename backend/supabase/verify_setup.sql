-- Orb-OS-01 — verify the database setup (read-only).
--
-- HOW TO RUN: after running backend/supabase/full_setup.sql, open the
-- Supabase project -> SQL Editor -> New query, paste this ENTIRE file and
-- click Run. It only reads the catalog (information_schema / pg_catalog);
-- it changes nothing.
--
-- WHAT IT CHECKS (one row per check, plus a TOTAL row at the end):
--   1. All 11 app tables exist.
--   2. Row level security is enabled on all 11.
--   3. Exactly 44 owner policies exist (4 per table: SELECT/INSERT/UPDATE/
--      DELETE, all named own_*), and no wide-open anon_* policy remains.
--   4. The anon role has no privileges on any app table.
--   5. The authenticated role has full CRUD on all 11 tables.
--   6. user_id is NOT NULL on the 10 domain tables (profiles uses id = auth
--      user id instead).
--   7. habit_entries has its (habit_id, date) uniqueness guard.
--   8. Every app table references auth.users (11 foreign keys: one per table).
--   9. At least 24 indexes exist across the app tables.
--   10. goals.manual_progress exists (migration 5): integer, NOT NULL,
--       DEFAULT 0, CHECK 0-100.
--   11. profiles.avatar_url is gone (migration 4 dropped it).
--   12. notes (migration 6) has its expected shape: title/body/category/
--       pinned/archived/tags columns, the tags-count CHECK, and RLS-owned
--       policy set counted in check 3.
--   13. status taxonomy (migration 7): goals.status allows
--       not_started/on_hold/cancelled and tasks.status allows cancelled.
--   14. calendar_events (migration 8) has its expected shape: title/
--       description/category/start_time/end_time/all_day columns and the
--       end>=start CHECK.
--   13. status taxonomy (migration 7): goals.status allows
--       not_started/on_hold/cancelled and tasks.status allows cancelled.
--
-- If every check says PASS and the TOTAL row says PASS (0 of 14 checks
-- failed), the database is ready: the app can sign users up, store their
-- data, and keep each user's rows private.
-- If a check says FAIL, re-run full_setup.sql (it is safe to re-run), then
-- run this file again. Do not hand-edit tables to make a check pass — fix
-- the setup script instead, so the fix survives the next fresh project.

WITH tables_11 AS (
  SELECT unnest(ARRAY[
    'goals', 'goal_milestones', 'tasks', 'profiles', 'habits',
    'habit_entries', 'routines', 'routine_activities', 'activity_logs',
    'notes', 'calendar_events'
  ]) AS table_name
),
checks AS (
  SELECT
    '1. all 11 tables exist' AS check_name,
    (SELECT count(*) FROM information_schema.tables t
      JOIN tables_11 ON tables_11.table_name = t.table_name
      WHERE t.table_schema = 'public') = 11 AS passed,
    (SELECT count(*)::text FROM information_schema.tables t
      JOIN tables_11 ON tables_11.table_name = t.table_name
      WHERE t.table_schema = 'public') || ' of 11 tables found' AS detail,
    1 AS ord
  UNION ALL
  SELECT
    '2. RLS enabled on all 11 tables',
    (SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN tables_11 ON tables_11.table_name = c.relname
      WHERE n.nspname = 'public' AND c.relrowsecurity) = 11,
    (SELECT count(*)::text FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN tables_11 ON tables_11.table_name = c.relname
      WHERE n.nspname = 'public' AND c.relrowsecurity) || ' of 11 tables have RLS on',
    2 AS ord
  UNION ALL
  SELECT
    '3. 44 owner policies (4 per table), no anon policies left',
    (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)
        AND policyname LIKE 'own\_%') = 44
      AND (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)
        AND policyname LIKE 'anon\_%') = 0,
    (SELECT count(*)::text FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)
        AND policyname LIKE 'own\_%') || ' own_* policies, ' ||
    (SELECT count(*)::text FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)
        AND policyname LIKE 'anon\_%') || ' anon_* policies',
    3 AS ord
  UNION ALL
  SELECT
    '4. anon role has no privileges on app tables',
    (SELECT count(*) FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_11)
        AND grantee = 'anon') = 0,
    (SELECT count(*)::text FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_11)
        AND grantee = 'anon') || ' anon grants found',
    4 AS ord
  UNION ALL
  SELECT
    '5. authenticated role has full CRUD on all 11 tables',
    (SELECT count(*) FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_11)
        AND grantee = 'authenticated'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 44,
    (SELECT count(*)::text FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_11)
        AND grantee = 'authenticated'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) || ' of 44 expected grants',
    5 AS ord
  UNION ALL
  SELECT
    '6. user_id is NOT NULL on the 10 domain tables',
    (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (
          'goals', 'goal_milestones', 'tasks', 'habits',
          'habit_entries', 'routines', 'routine_activities', 'activity_logs',
          'notes', 'calendar_events')
        AND column_name = 'user_id'
        AND is_nullable = 'NO') = 10,
    (SELECT count(*)::text FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (
          'goals', 'goal_milestones', 'tasks', 'habits',
          'habit_entries', 'routines', 'routine_activities', 'activity_logs',
          'notes', 'calendar_events')
        AND column_name = 'user_id'
        AND is_nullable = 'NO') || ' of 10 user_id columns are NOT NULL',
    6 AS ord
  UNION ALL
  SELECT
    '7. habit_entries is unique per habit per day',
    (SELECT count(*) FROM pg_index i
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public' AND t.relname = 'habit_entries' AND i.indisunique
        AND (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
             FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum)
            = 'habit_id,date') = 1,
    'unique (habit_id, date) ' ||
    CASE WHEN (SELECT count(*) FROM pg_index i
      JOIN pg_class t ON t.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      WHERE n.nspname = 'public' AND t.relname = 'habit_entries' AND i.indisunique
        AND (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
             FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
             JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum)
            = 'habit_id,date') = 1 THEN 'present' ELSE 'MISSING' END,
    7 AS ord
  UNION ALL
  SELECT
    '8. every app table references auth.users',
    (SELECT count(*) FROM pg_constraint
      WHERE contype = 'f'
        AND confrelid = 'auth.users'::regclass
        AND conrelid IN (
          SELECT c.oid FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname IN (SELECT table_name FROM tables_11))) = 11,
    (SELECT count(*)::text FROM pg_constraint
      WHERE contype = 'f'
        AND confrelid = 'auth.users'::regclass
        AND conrelid IN (
          SELECT c.oid FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname IN (SELECT table_name FROM tables_11))) || ' of 11 foreign keys to auth.users',
    8 AS ord
  UNION ALL
  SELECT
    '9. indexes exist across the app tables',
    (SELECT count(*) FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)) >= 24,
    (SELECT count(*)::text FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_11)) || ' indexes found',
    9 AS ord
  UNION ALL
  SELECT
    '10. goals.manual_progress exists (migration 5)',
    EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'goals'
        AND column_name = 'manual_progress'
        AND data_type = 'integer' AND is_nullable = 'NO'
        AND column_default = '0'
    )
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.goals'::regclass
        AND pg_get_constraintdef(oid) LIKE '%manual_progress >= 0%'
        AND pg_get_constraintdef(oid) LIKE '%manual_progress <= 100%'
    ),
    CASE WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'goals'
        AND column_name = 'manual_progress'
        AND data_type = 'integer' AND is_nullable = 'NO'
        AND column_default = '0'
    )
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.goals'::regclass
        AND pg_get_constraintdef(oid) LIKE '%manual_progress >= 0%'
        AND pg_get_constraintdef(oid) LIKE '%manual_progress <= 100%'
    ) THEN 'manual_progress integer NOT NULL DEFAULT 0, CHECK 0-100 present'
      ELSE 'manual_progress missing or wrong (column / CHECK)' END,
    10 AS ord
  UNION ALL
  SELECT
    '11. profiles.avatar_url dropped (migration 4)',
    NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'profiles'
        AND column_name = 'avatar_url'
    ),
    CASE WHEN NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'profiles'
        AND column_name = 'avatar_url'
    ) THEN 'avatar_url absent' ELSE 'avatar_url still present' END,
    11 AS ord
  UNION ALL
  SELECT
    '12. notes table has its expected shape (migration 6)',
    (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'notes'
        AND column_name IN (
          'id', 'user_id', 'title', 'body', 'category',
          'pinned', 'archived', 'tags', 'goal_id', 'task_id',
          'created_at', 'updated_at')) = 12
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.notes'::regclass
        AND pg_get_constraintdef(oid) LIKE '%array_length(tags, 1)%'),
    CASE WHEN (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'notes'
        AND column_name IN (
          'id', 'user_id', 'title', 'body', 'category',
          'pinned', 'archived', 'tags', 'goal_id', 'task_id',
          'created_at', 'updated_at')) = 12
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.notes'::regclass
        AND pg_get_constraintdef(oid) LIKE '%array_length(tags, 1)%')
    THEN 'all 12 notes columns present, tags-count CHECK present'
      ELSE 'notes table missing or wrong shape (run full_setup.sql)' END,
    12 AS ord
  UNION ALL
  SELECT
    '13. status taxonomy widened (migration 7)',
    EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.goals'::regclass
        AND conname = 'goals_status_taxonomy_check'
        AND pg_get_constraintdef(oid) LIKE '%not_started%'
        AND pg_get_constraintdef(oid) LIKE '%on_hold%'
        AND pg_get_constraintdef(oid) LIKE '%cancelled%'
    )
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.tasks'::regclass
        AND conname = 'tasks_status_taxonomy_check'
        AND pg_get_constraintdef(oid) LIKE '%cancelled%'
    ),
    CASE WHEN EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.goals'::regclass
        AND conname = 'goals_status_taxonomy_check'
        AND pg_get_constraintdef(oid) LIKE '%not_started%'
        AND pg_get_constraintdef(oid) LIKE '%on_hold%'
        AND pg_get_constraintdef(oid) LIKE '%cancelled%'
    )
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.tasks'::regclass
        AND conname = 'tasks_status_taxonomy_check'
        AND pg_get_constraintdef(oid) LIKE '%cancelled%'
    ) THEN 'goals.status and tasks.status allow the spec statuses'
      ELSE 'status taxonomy constraints missing (run full_setup.sql)' END,
    13 AS ord
  UNION ALL
  SELECT
    '14. calendar_events has its expected shape (migration 8)',
    (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'calendar_events'
        AND column_name IN (
          'id', 'user_id', 'title', 'description', 'category',
          'start_time', 'end_time', 'all_day', 'created_at', 'updated_at')) = 10
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.calendar_events'::regclass
        AND conname = 'calendar_events_time_order_check'),
    CASE WHEN (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'calendar_events'
        AND column_name IN (
          'id', 'user_id', 'title', 'description', 'category',
          'start_time', 'end_time', 'all_day', 'created_at', 'updated_at')) = 10
    AND EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE contype = 'c' AND conrelid = 'public.calendar_events'::regclass
        AND conname = 'calendar_events_time_order_check')
    THEN 'all 10 calendar_events columns present, end>=start CHECK present'
      ELSE 'calendar_events table missing or wrong shape (run full_setup.sql)' END,
    14 AS ord
)
SELECT check_name, status, detail FROM (
  SELECT
    check_name,
    CASE WHEN passed THEN 'PASS' ELSE 'FAIL' END AS status,
    detail,
    ord
  FROM checks
  UNION ALL
  SELECT
    'TOTAL',
    CASE WHEN (SELECT count(*) FROM checks WHERE NOT passed) = 0 THEN 'PASS' ELSE 'FAIL' END,
    (SELECT count(*)::text FROM checks WHERE NOT passed) || ' of 14 checks failed',
    99
) ORDER BY ord;
