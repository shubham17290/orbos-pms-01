-- Orb-OS-01 — verify the database setup (read-only).
--
-- HOW TO RUN: after running backend/supabase/full_setup.sql, open the
-- Supabase project -> SQL Editor -> New query, paste this ENTIRE file and
-- click Run. It only reads the catalog (information_schema / pg_catalog);
-- it changes nothing.
--
-- WHAT IT CHECKS (one row per check, plus a TOTAL row at the end):
--   1. All 9 app tables exist.
--   2. Row level security is enabled on all 9.
--   3. Exactly 36 owner policies exist (4 per table: SELECT/INSERT/UPDATE/
--      DELETE, all named own_*), and no wide-open anon_* policy remains.
--   4. The anon role has no privileges on any app table.
--   5. The authenticated role has full CRUD on all 9 tables.
--   6. user_id is NOT NULL on the 8 domain tables (profiles uses id = auth
--      user id instead).
--   7. habit_entries has its (habit_id, date) uniqueness guard.
--   8. Every app table references auth.users (9 foreign keys: one per table).
--   9. At least 15 indexes exist across the app tables.
--   10. goals.manual_progress exists (migration 5): integer, NOT NULL,
--       DEFAULT 0, CHECK 0-100.
--   11. profiles.avatar_url is gone (migration 4 dropped it).
--
-- If every check says PASS and the TOTAL row says PASS (0 of 11 checks
-- failed), the database is ready: the app can sign users up, store their
-- data, and keep each user's rows private.
-- If a check says FAIL, re-run full_setup.sql (it is safe to re-run), then
-- run this file again. Do not hand-edit tables to make a check pass — fix
-- the setup script instead, so the fix survives the next fresh project.

WITH tables_9 AS (
  SELECT unnest(ARRAY[
    'goals', 'goal_milestones', 'tasks', 'profiles', 'habits',
    'habit_entries', 'routines', 'routine_activities', 'activity_logs'
  ]) AS table_name
),
checks AS (
  SELECT
    '1. all 9 tables exist' AS check_name,
    (SELECT count(*) FROM information_schema.tables t
      JOIN tables_9 ON tables_9.table_name = t.table_name
      WHERE t.table_schema = 'public') = 9 AS passed,
    (SELECT count(*)::text FROM information_schema.tables t
      JOIN tables_9 ON tables_9.table_name = t.table_name
      WHERE t.table_schema = 'public') || ' of 9 tables found' AS detail,
    1 AS ord
  UNION ALL
  SELECT
    '2. RLS enabled on all 9 tables',
    (SELECT count(*) FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN tables_9 ON tables_9.table_name = c.relname
      WHERE n.nspname = 'public' AND c.relrowsecurity) = 9,
    (SELECT count(*)::text FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN tables_9 ON tables_9.table_name = c.relname
      WHERE n.nspname = 'public' AND c.relrowsecurity) || ' of 9 tables have RLS on',
    2 AS ord
  UNION ALL
  SELECT
    '3. 36 owner policies (4 per table), no anon policies left',
    (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)
        AND policyname LIKE 'own\_%') = 36
      AND (SELECT count(*) FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)
        AND policyname LIKE 'anon\_%') = 0,
    (SELECT count(*)::text FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)
        AND policyname LIKE 'own\_%') || ' own_* policies, ' ||
    (SELECT count(*)::text FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)
        AND policyname LIKE 'anon\_%') || ' anon_* policies',
    3 AS ord
  UNION ALL
  SELECT
    '4. anon role has no privileges on app tables',
    (SELECT count(*) FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_9)
        AND grantee = 'anon') = 0,
    (SELECT count(*)::text FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_9)
        AND grantee = 'anon') || ' anon grants found',
    4 AS ord
  UNION ALL
  SELECT
    '5. authenticated role has full CRUD on all 9 tables',
    (SELECT count(*) FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_9)
        AND grantee = 'authenticated'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) = 36,
    (SELECT count(*)::text FROM information_schema.table_privileges
      WHERE table_schema = 'public'
        AND table_name IN (SELECT table_name FROM tables_9)
        AND grantee = 'authenticated'
        AND privilege_type IN ('SELECT', 'INSERT', 'UPDATE', 'DELETE')) || ' of 36 expected grants',
    5 AS ord
  UNION ALL
  SELECT
    '6. user_id is NOT NULL on the 8 domain tables',
    (SELECT count(*) FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (
          'goals', 'goal_milestones', 'tasks', 'habits',
          'habit_entries', 'routines', 'routine_activities', 'activity_logs')
        AND column_name = 'user_id'
        AND is_nullable = 'NO') = 8,
    (SELECT count(*)::text FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN (
          'goals', 'goal_milestones', 'tasks', 'habits',
          'habit_entries', 'routines', 'routine_activities', 'activity_logs')
        AND column_name = 'user_id'
        AND is_nullable = 'NO') || ' of 8 user_id columns are NOT NULL',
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
            AND c.relname IN (SELECT table_name FROM tables_9))) = 9,
    (SELECT count(*)::text FROM pg_constraint
      WHERE contype = 'f'
        AND confrelid = 'auth.users'::regclass
        AND conrelid IN (
          SELECT c.oid FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public'
            AND c.relname IN (SELECT table_name FROM tables_9))) || ' of 9 foreign keys to auth.users',
    8 AS ord
  UNION ALL
  SELECT
    '9. indexes exist across the app tables',
    (SELECT count(*) FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)) >= 15,
    (SELECT count(*)::text FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN (SELECT table_name FROM tables_9)) || ' indexes found',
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
    (SELECT count(*)::text FROM checks WHERE NOT passed) || ' of 11 checks failed',
    99
) ORDER BY ord;
