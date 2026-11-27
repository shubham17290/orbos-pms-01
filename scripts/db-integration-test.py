#!/usr/bin/env python3
"""Orb-OS-01 database integration test (throwaway PostgreSQL).

What it does, against a throwaway PostgreSQL 16.2 started by pgserver
(data directory is a fresh temp dir, deleted afterwards -- nothing here
touches the live Supabase project):

  1. Parses backend/supabase/full_setup.sql with pglast.
  2. Creates the auth stub (auth.users + auth.uid()) and the anon /
     authenticated roles the migrations grant policies to, then applies
     full_setup.sql on a FRESH database and requires it to apply clean.
  3. Runs backend/supabase/verify_setup.sql and requires 11/11 + TOTAL PASS.
  4. Checks migration 5 (manual_progress column + CHECK 0-100, avatar_url
     dropped, progress -> manual_progress backfill on first apply only).
  5. Re-runs full_setup.sql (idempotency) and requires verify 11/11 again
     with the backfill untouched.
  6. Runs an RLS / constraint / cascade smoke: anon blocked from all 9
     tables, a second user cannot read/update/delete/insert-as the first
     user's rows, the owner can CRUD their own rows, foreign keys,
     unique (habit_entries (habit_id, date)) and CHECK (manual_progress
     0-100) constraints enforced, and ON DELETE cascades work.

Prerequisites (Python 3, stdlib + pgserver + pglast):

    python3 -m venv /tmp/pgvenv && /tmp/pgvenv/bin/pip install pgserver pglast

Run (with the venv active, so `python3` is the venv python):

    npm run test:db

... or directly:

    /tmp/pgvenv/bin/python scripts/db-integration-test.py

Harness notes:
  - pgserver's psql() prints SQL errors but does NOT raise, and (without
    ON_ERROR_STOP) keeps running after an error. The apply/verify steps
    therefore run with ON_ERROR_STOP so a failed statement fails loudly,
    while the smoke tests assert on ROW COUNTS (never on exceptions):
    a rejected INSERT/UPDATE/DELETE leaves the count unchanged, and a
    permission-denied SELECT returns no count line at all.
  - Each psql() call is a fresh session, so per-user state is set inside
    every call: SET ROLE <role> + set_config() for the JWT claims and
    the app.current_user fallback that the auth.uid() stub reads. The
    stub mirrors real Supabase: auth.uid() reads request.jwt.claims ->
    'sub' first (what Supabase sets from the JWT), falling back to
    app.current_user (the harness convenience setting).
  - The psql session connects as the postgres superuser, which bypasses
    RLS -- so every RLS assertion runs under SET ROLE anon/authenticated,
    never as superuser. Seeding runs as superuser on purpose (setup only).
"""

import subprocess
import sys
import tempfile
from pathlib import Path

try:
    import pgserver
    import pglast
except ImportError:
    print(
        "db-integration-test: missing Python prerequisites (pgserver and/or pglast).\n"
        "Create a venv and install them:\n"
        "  python3 -m venv /tmp/pgvenv && /tmp/pgvenv/bin/pip install pgserver pglast\n"
        "Then re-run with the venv active (or /tmp/pgvenv/bin/python "
        "scripts/db-integration-test.py).",
        file=sys.stderr,
    )
    raise SystemExit(2)

REPO_ROOT = Path(__file__).resolve().parent.parent
SQL_DIR = REPO_ROOT / "backend" / "supabase"
MIGRATIONS_DIR = SQL_DIR / "migrations"

TABLES_9 = [
    "goals",
    "goal_milestones",
    "tasks",
    "profiles",
    "habits",
    "habit_entries",
    "routines",
    "routine_activities",
    "activity_logs",
]

# Fixed UUIDs for the two smoke-test users and their seed rows.
USER_A = "11111111-1111-4111-8111-111111111111"
USER_B = "22222222-2222-4222-8222-222222222222"
GOAL_A = "33333333-3333-4333-8333-333333333333"
MILESTONE_A = "33333333-3333-4333-8333-333333333334"
TASK_PARENT = "44444444-4444-4444-8444-444444444444"
TASK_CHILD = "44444444-4444-4444-8444-444444444445"
TASK_OTHER = "44444444-4444-4444-8444-444444444446"
HABIT_A = "55555555-5555-4555-8555-555555555555"
ENTRY_A = "55555555-5555-4555-8555-555555555556"
ROUTINE_A = "66666666-6666-4666-8666-666666666666"
ACTIVITY_A = "66666666-6666-4666-8666-666666666667"
LOG_A = "77777777-7777-4777-8777-777777777777"
GOAL_NEW = "88888888-8888-4888-8888-888888888888"  # owner-CRUD probe
GOAL_B = "99999999-9999-4999-8999-999999999999"  # user B's own goal
NONEXISTENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"  # FK target that exists nowhere

SETUP_AUTH = """
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text
);
-- Mirrors real Supabase: auth.uid() reads the JWT claims. The
-- app.current_user fallback is the harness convenience setting (same
-- approach as the PR #11 verification harness).
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE
AS $$ SELECT CASE
  WHEN NULLIF(current_setting('request.jwt.claims', true), '') IS NOT NULL
    THEN (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  ELSE NULLIF(current_setting('app.current_user', true), '')::uuid
END $$;
-- Supabase roles do not exist in vanilla Postgres; the migrations grant
-- policies TO authenticated / anon, so they must exist for the file to apply.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;
"""

failures = []


def check(name, cond, detail=""):
    print(("PASS" if cond else "FAIL"), "-", name, detail)
    if not cond:
        failures.append(name)


def digit_lines(out):
    return [line.strip() for line in out.splitlines() if line.strip().isdigit()]


def count_of(out):
    """First all-digit line of psql output, or None if the query errored
    (e.g. permission denied) and returned no count."""
    lines = digit_lines(out)
    return int(lines[0]) if lines else None


def as_user_sql(role, user_id, sql):
    """Prefix SQL with per-session role + identity. Each psql() call is a
    fresh session, so this must be part of every user-scoped call."""
    if role == "postgres":
        return sql
    claims = (
        '{"sub": "%s", "role": "authenticated", "aud": "authenticated"}' % user_id
        if user_id
        else ""
    )
    return (
        f"SET ROLE {role};\n"
        f"SELECT set_config('request.jwt.claims', '{claims}', false);\n"
        f"SELECT set_config('app.current_user', '{user_id or ''}', false);\n"
        f"{sql}"
    )


def run_as(server, role, user_id, sql):
    return server.psql(as_user_sql(role, user_id, sql))


def count_as(server, role, user_id, table, where=""):
    query = f"SELECT count(*) FROM public.{table}"
    if where:
        query += f" WHERE {where}"
    return count_of(run_as(server, role, user_id, query + ";"))


def apply_strict(server, sql, name):
    """Run SQL with ON_ERROR_STOP so a failed statement fails this step
    loudly instead of being printed and skipped."""
    try:
        server.psql("\\set ON_ERROR_STOP on\n" + sql)
    except subprocess.CalledProcessError as exc:
        check(name, False, f"(psql exited {exc.returncode}; see error above)")
        return False
    check(name, True)
    return True


def verify_ok(out):
    pass_rows = sum(1 for line in out.splitlines() if "| PASS" in line)
    return "TOTAL" in out and "| FAIL" not in out and pass_rows == 12


def main():
    full = (SQL_DIR / "full_setup.sql").read_text()
    verify = (SQL_DIR / "verify_setup.sql").read_text()

    # 0. Parse check.
    stmts = pglast.parse_sql(full)
    print(f"full_setup.sql parses: {len(stmts)} statements")
    check("full_setup.sql parses", len(stmts) > 160, f"({len(stmts)} statements)")

    pgdata = tempfile.mkdtemp(prefix="orb-os-01-dbtest-")
    server = pgserver.get_server(pgdata, cleanup_mode="delete")
    try:
        print("Postgres:", server.get_uri())
        print("Version:", server.psql("SELECT version();").strip().splitlines()[0])
        if not apply_strict(server, SETUP_AUTH, "auth stub + anon/authenticated roles created"):
            return 1

        # 1. Fresh apply of the whole file.
        if not apply_strict(server, full, "full_setup.sql applies clean on fresh DB"):
            return 1

        # 2. verify_setup.sql: 11/11 + TOTAL PASS.
        out = server.psql("\\set ON_ERROR_STOP on\n" + verify)
        print(out)
        check("verify_setup.sql 11/11 + TOTAL PASS (fresh)", verify_ok(out))

        # 3. Migration 5 column checks.
        col = server.psql(
            "SELECT column_name, column_default, is_nullable FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='goals' AND column_name='manual_progress';"
        )
        print("manual_progress column:", col.strip())
        check(
            "manual_progress column exists with default 0",
            "manual_progress" in col and "0" in col,
        )
        chk = server.psql(
            "SELECT conname FROM pg_constraint WHERE conrelid='public.goals'::regclass "
            "AND pg_get_constraintdef(oid) LIKE '%manual_progress%';"
        )
        print("manual_progress CHECK:", chk.strip())
        check("manual_progress CHECK constraint present", "manual_progress" in chk)
        av = server.psql(
            "SELECT column_name FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name='profiles' AND column_name='avatar_url';"
        )
        check("avatar_url column dropped from profiles", "avatar_url" not in av)

        # 4. Backfill test: drop the app tables (NOT the public schema --
        #    a re-created schema loses its default USAGE grant for the
        #    anon/authenticated roles, which would break every RLS check
        #    below for the wrong reason), apply migrations 1-4 only,
        #    insert a goal with progress 60, then apply migration 5 and
        #    expect manual_progress 60.
        server.psql(
            "DROP TABLE IF EXISTS public.goals, public.goal_milestones, public.tasks, "
            "public.profiles, public.habits, public.habit_entries, public.routines, "
            "public.routine_activities, public.activity_logs CASCADE;"
        )
        apply_strict(server, SETUP_AUTH, "auth stub re-created after schema reset")
        for m in [
            "20261109131232_create_goals_tasks_schema.sql",
            "20261122120000_add_user_scoping.sql",
            "20261122120001_create_habits_routines_activity_profiles.sql",
            "20261127120000_drop_avatar_url.sql",
        ]:
            apply_strict(server, (MIGRATIONS_DIR / m).read_text(), f"migration {m} applies")
        server.psql(
            "\\set ON_ERROR_STOP on\n"
            f"INSERT INTO auth.users (id, email) VALUES ('{USER_A}', 'a@example.com');"
        )
        server.psql(
            "\\set ON_ERROR_STOP on\n"
            "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress) "
            f"VALUES ('{GOAL_A}', '{USER_A}', 'T', '', 'other', 'medium', 'active', 60);"
        )
        apply_strict(
            server,
            (MIGRATIONS_DIR / "20261127120001_add_manual_progress.sql").read_text(),
            "migration 5 applies",
        )
        backfill = server.psql(
            f"SELECT progress, manual_progress FROM public.goals WHERE id='{GOAL_A}';"
        )
        print("backfill row:", backfill.strip())
        check(
            "backfill copies progress 60 -> manual_progress",
            "60" in backfill and backfill.count("60") >= 2,
        )

        # 5. CHECK enforcement: 101 and -1 must be rejected. (psql prints
        #    errors but does not raise, so assert on the row count instead.)
        for bad in (101, -1):
            bad_id = f"44444444-4444-4444-8444-44444444444{abs(bad) % 10}"
            server.psql(
                "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress, manual_progress) "
                f"VALUES ('{bad_id}', '{USER_A}', 'T', '', 'other', 'medium', 'active', 0, {bad});"
            )
            n = count_as(server, "postgres", None, "goals", f"id='{bad_id}'")
            check(f"manual_progress={bad} rejected by CHECK", n == 0, f"(count: {n})")
        server.psql(
            "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress, manual_progress) "
            f"VALUES ('55555555-5555-4555-8555-555555555555', '{USER_A}', 'T', '', 'other', 'medium', 'active', 0, 50);"
        )
        n = count_as(server, "postgres", None, "goals", "id='55555555-5555-4555-8555-555555555555'")
        check("manual_progress=50 inserts fine", n == 1, f"(count: {n})")

        # 6. Re-run the whole full_setup.sql: idempotent, migration 5 DO
        #    block no-op (backfill not clobbered).
        if not apply_strict(server, full, "full_setup.sql re-runnable (idempotency)"):
            return 1
        still = server.psql(
            f"SELECT manual_progress FROM public.goals WHERE id='{GOAL_A}';"
        )
        print("manual_progress after full re-run:", still.strip())
        check("full re-run does not clobber backfill (still 60)", "60" in still)
        out2 = server.psql("\\set ON_ERROR_STOP on\n" + verify)
        check("verify_setup.sql still 11/11 after re-run", verify_ok(out2))

        # 7. RLS / constraint / cascade smoke. Seed from a known-empty
        #    state (superuser truncates; RLS is bypassed for setup only).
        server.psql(
            "\\set ON_ERROR_STOP on\n"
            "TRUNCATE public.goals, public.goal_milestones, public.tasks, public.profiles, "
            "public.habits, public.habit_entries, public.routines, public.routine_activities, "
            "public.activity_logs CASCADE;"
        )
        seed = f"""
INSERT INTO auth.users (id, email) VALUES
  ('{USER_A}', 'ada@example.com'), ('{USER_B}', 'bob@example.com')
  ON CONFLICT (id) DO NOTHING;
INSERT INTO public.profiles (id, name, email) VALUES ('{USER_A}', 'Ada Lovelace', 'ada@example.com');
INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress, manual_progress)
  VALUES ('{GOAL_A}', '{USER_A}', 'Learn Spanish', '', 'personal_development', 'high', 'active', 0, 0);
INSERT INTO public.goal_milestones (id, goal_id, user_id, title, completed, position)
  VALUES ('{MILESTONE_A}', '{GOAL_A}', '{USER_A}', 'Finish lesson 1', false, 0);
INSERT INTO public.tasks (id, user_id, goal_id, title, status)
  VALUES ('{TASK_PARENT}', '{USER_A}', '{GOAL_A}', 'Do lesson 1', 'todo');
INSERT INTO public.tasks (id, user_id, parent_task_id, title, status)
  VALUES ('{TASK_CHILD}', '{USER_A}', '{TASK_PARENT}', 'Subtask: vocab', 'todo');
INSERT INTO public.tasks (id, user_id, goal_id, title, status)
  VALUES ('{TASK_OTHER}', '{USER_A}', '{GOAL_A}', 'Read chapter 2', 'todo');
INSERT INTO public.habits (id, user_id, name, frequency, start_date)
  VALUES ('{HABIT_A}', '{USER_A}', 'Read daily', 'daily', '2026-11-01');
INSERT INTO public.habit_entries (id, user_id, habit_id, date, completed)
  VALUES ('{ENTRY_A}', '{USER_A}', '{HABIT_A}', '2026-11-27', true);
INSERT INTO public.routines (id, user_id, name) VALUES ('{ROUTINE_A}', '{USER_A}', 'Morning routine');
INSERT INTO public.routine_activities (id, user_id, routine_id, title, duration_minutes, "order")
  VALUES ('{ACTIVITY_A}', '{USER_A}', '{ROUTINE_A}', 'Stretch', 10, 1);
INSERT INTO public.activity_logs (id, user_id, type, entity_type, entity_id, title)
  VALUES ('{LOG_A}', '{USER_A}', 'goal_created', 'goal', '{GOAL_A}', 'Goal created');
"""
        if not apply_strict(server, seed, "smoke seed data inserted (2 users, 1 goal + rows)"):
            return 1

        # S1. anon is blocked from all 9 tables (no grants: SELECT errors,
        # so no count line comes back).
        anon_blocked = []
        for table in TABLES_9:
            n = count_as(server, "anon", None, table)
            anon_blocked.append(n is None)
        check("anon blocked from all 9 tables (SELECT returns no rows)", all(anon_blocked),
              f"({sum(anon_blocked)}/9 blocked)")

        # S2. A second user cannot read the first user's rows.
        b_sees = {t: count_as(server, "authenticated", USER_B, t) for t in TABLES_9}
        check("user B reads 0 rows on all 9 tables", all(v == 0 for v in b_sees.values()),
              f"({b_sees})")
        check("user A reads own goal", count_as(server, "authenticated", USER_A, "goals") == 1)

        # S3/S4. B cannot update or delete A's rows.
        run_as(server, "authenticated", USER_B,
               f"UPDATE public.goals SET title='pwned' WHERE id='{GOAL_A}';")
        check("user B update of A's goal has no effect",
              count_as(server, "authenticated", USER_A, "goals", "title='pwned'") == 0
              and count_as(server, "authenticated", USER_A, "goals", "title='Learn Spanish'") == 1)
        run_as(server, "authenticated", USER_B,
               f"DELETE FROM public.goals WHERE id='{GOAL_A}';")
        check("user B delete of A's goal has no effect",
              count_as(server, "authenticated", USER_A, "goals") == 1)

        # S5. B cannot insert a row owned by A, but can insert their own.
        run_as(server, "authenticated", USER_B,
               "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress) "
               f"VALUES ('{GOAL_NEW}', '{USER_A}', 'Forged', '', 'other', 'medium', 'active', 0);")
        check("user B insert-as-A rejected",
              count_as(server, "authenticated", USER_A, "goals") == 1)
        run_as(server, "authenticated", USER_B,
               "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress) "
               f"VALUES ('{GOAL_B}', '{USER_B}', 'My goal', '', 'other', 'medium', 'active', 0);")
        check("user B can insert own goal",
              count_as(server, "authenticated", USER_B, "goals") == 1
              and count_as(server, "authenticated", USER_A, "goals") == 1)
        run_as(server, "authenticated", USER_B,
               f"DELETE FROM public.goals WHERE id='{GOAL_B}';")
        check("user B delete of own goal works",
              count_as(server, "authenticated", USER_B, "goals") == 0)

        # S6. Owner CRUD on their own rows.
        run_as(server, "authenticated", USER_A,
               "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress) "
               f"VALUES ('{GOAL_NEW}', '{USER_A}', 'New goal', '', 'other', 'medium', 'active', 0);")
        check("owner insert works",
              count_as(server, "authenticated", USER_A, "goals") == 2)
        run_as(server, "authenticated", USER_A,
               f"UPDATE public.goals SET title='Renamed goal' WHERE id='{GOAL_NEW}';")
        check("owner update works",
              count_as(server, "authenticated", USER_A, "goals", "title='Renamed goal'") == 1)
        run_as(server, "authenticated", USER_A,
               f"DELETE FROM public.goals WHERE id='{GOAL_NEW}';")
        check("owner delete works",
              count_as(server, "authenticated", USER_A, "goals") == 1)

        # S7. Foreign keys enforced.
        fk_probes = [
            # (name, insert, table, where, role) -- the unknown-user probe
            # runs as superuser: as user A it would be rejected by the RLS
            # WITH CHECK first (auth.uid() != user_id), so the FK itself
            # would never be exercised.
            ("task with unknown goal_id",
             "INSERT INTO public.tasks (id, user_id, goal_id, title) "
             f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '{USER_A}', '{NONEXISTENT}', 'Bad goal');",
             "tasks", "id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'", "authenticated"),
            ("milestone with unknown goal_id",
             "INSERT INTO public.goal_milestones (id, goal_id, user_id, title) "
             f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '{NONEXISTENT}', '{USER_A}', 'Bad');",
             "goal_milestones", "id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'", "authenticated"),
            ("habit_entry with unknown habit_id",
             "INSERT INTO public.habit_entries (id, user_id, habit_id, date) "
             f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3', '{USER_A}', '{NONEXISTENT}', '2026-11-27');",
             "habit_entries", "id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'", "authenticated"),
            ("task with unknown user_id",
             "INSERT INTO public.tasks (id, user_id, title) "
             f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4', '{NONEXISTENT}', 'Bad user');",
             "tasks", "id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4'", "postgres"),
        ]
        for name, insert, table, where, role in fk_probes:
            run_as(server, role, USER_A if role == "authenticated" else None, insert)
            n = count_as(server, "postgres", None, table, where)
            check(f"FK enforced: {name} rejected", n == 0, f"(count: {n})")

        # S8. Unique (habit_id, date) enforced on habit_entries.
        run_as(server, "authenticated", USER_A,
               "INSERT INTO public.habit_entries (id, user_id, habit_id, date, completed) "
               f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb5', '{USER_A}', '{HABIT_A}', '2026-11-27', false);")
        check("unique (habit_id, date): duplicate entry rejected",
              count_as(server, "authenticated", USER_A, "habit_entries",
                       f"habit_id='{HABIT_A}' AND date='2026-11-27'") == 1)
        run_as(server, "authenticated", USER_A,
               "INSERT INTO public.habit_entries (id, user_id, habit_id, date, completed) "
               f"VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb6', '{USER_A}', '{HABIT_A}', '2026-11-26', true);")
        check("unique (habit_id, date): different date inserts fine",
              count_as(server, "authenticated", USER_A, "habit_entries",
                       f"habit_id='{HABIT_A}'") == 2)

        # S9. CHECK constraints enforced (manual_progress 0-100, progress,
        #    goal status enum).
        check_probes = [
            ("manual_progress=101 rejected",
             f"VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccc01', '{USER_A}', 'T', '', 'other', 'medium', 'active', 0, 101);",
             "id='cccccccc-cccc-4ccc-8ccc-cccccccccc01'"),
            ("manual_progress=-1 rejected",
             f"VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccc02', '{USER_A}', 'T', '', 'other', 'medium', 'active', 0, -1);",
             "id='cccccccc-cccc-4ccc-8ccc-cccccccccc02'"),
            ("progress=101 rejected",
             f"VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccc03', '{USER_A}', 'T', '', 'other', 'medium', 'active', 101, 0);",
             "id='cccccccc-cccc-4ccc-8ccc-cccccccccc03'"),
            ("status='bogus' rejected",
             f"VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccc04', '{USER_A}', 'T', '', 'other', 'medium', 'bogus', 0, 0);",
             "id='cccccccc-cccc-4ccc-8ccc-cccccccccc04'"),
        ]
        for name, values, where in check_probes:
            run_as(server, "authenticated", USER_A,
                   "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress, manual_progress) "
                   + values)
            n = count_as(server, "authenticated", USER_A, "goals", where)
            check(f"CHECK enforced: {name}", n == 0, f"(count: {n})")
        run_as(server, "authenticated", USER_A,
               "INSERT INTO public.goals (id, user_id, title, description, category, priority, status, progress, manual_progress) "
               f"VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccc05', '{USER_A}', 'T', '', 'other', 'medium', 'active', 0, 50);")
        check("CHECK enforced: manual_progress=50 inserts fine",
              count_as(server, "authenticated", USER_A, "goals",
                       "id='cccccccc-cccc-4ccc-8ccc-cccccccccc05'") == 1)
        run_as(server, "authenticated", USER_A,
               "DELETE FROM public.goals WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccc05';")

        # S10. ON DELETE cascades.
        run_as(server, "authenticated", USER_A,
               f"DELETE FROM public.tasks WHERE id='{TASK_PARENT}';")
        check("cascade: deleting parent task deletes subtask",
              count_as(server, "authenticated", USER_A, "tasks", f"id='{TASK_CHILD}'") == 0
              and count_as(server, "authenticated", USER_A, "tasks", f"id='{TASK_OTHER}'") == 1)
        run_as(server, "authenticated", USER_A,
               f"DELETE FROM public.goals WHERE id='{GOAL_A}';")
        check("cascade: deleting goal deletes its milestones",
              count_as(server, "authenticated", USER_A, "goal_milestones") == 0)
        check("goal delete keeps tasks, unlinked (goal_id NULL)",
              count_as(server, "authenticated", USER_A, "tasks", f"id='{TASK_OTHER}'") == 1
              and count_as(server, "authenticated", USER_A, "tasks",
                           f"id='{TASK_OTHER}' AND goal_id IS NULL") == 1)
        run_as(server, "authenticated", USER_A,
               f"DELETE FROM public.habits WHERE id='{HABIT_A}';")
        check("cascade: deleting habit deletes its entries",
              count_as(server, "authenticated", USER_A, "habit_entries") == 0)
        run_as(server, "authenticated", USER_A,
               f"DELETE FROM public.routines WHERE id='{ROUTINE_A}';")
        check("cascade: deleting routine deletes its activities",
              count_as(server, "authenticated", USER_A, "routine_activities") == 0)

        # S11. Deleting the auth user cascades to all their rows.
        server.psql(f"DELETE FROM auth.users WHERE id='{USER_A}';")
        check("cascade: deleting auth user removes all their rows",
              count_as(server, "postgres", None, "goals") == 0
              and count_as(server, "postgres", None, "tasks") == 0
              and count_as(server, "postgres", None, "profiles") == 0
              and count_as(server, "postgres", None, "activity_logs") == 0)
    finally:
        server.cleanup()

    print()
    print("FAILURES:", failures if failures else "none -- all DB integration checks passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
