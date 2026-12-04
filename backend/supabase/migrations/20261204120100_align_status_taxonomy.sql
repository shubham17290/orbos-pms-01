/*
# Align goal/task status taxonomy with the spec (D4, partial)

The master spec (Module 02/04) defines goal statuses
Not Started / In Progress / On Hold / Completed / Cancelled and task
statuses Todo / In Progress / Completed / Cancelled. The existing schema
had goals ('active','completed','archived') and tasks
('todo','in_progress','completed').

1. Changes
- `goals.status` gains 'not_started', 'on_hold', 'cancelled'. 'active'
  remains the In Progress value (kept for backward compatibility with
  existing rows and code; the UI labels it "In Progress"). 'archived' is
  kept — it is a repository feature layered on the spec statuses.
- `tasks.status` gains 'cancelled'.

2. Modified Tables
- goals: replace the status CHECK constraint.
- tasks: replace the status CHECK constraint.

3. Compatibility
- Pure widening: every pre-existing value stays valid, so no data backfill
  is needed and old rows keep working. The app treats cancelled as
  non-actionable (excluded from pending/overdue views and from
  linked-task progress denominators) and treats goal statuses other than
  active/completed as user-managed (the progress recalc only auto-moves
  goals between active and completed).

4. Important Notes
- The old constraints were created inline (auto-named goals_status_check /
  tasks_status_check); the DO block drops them if present so re-running is
  safe, and re-adds CHECK constraints with the widened value sets.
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
