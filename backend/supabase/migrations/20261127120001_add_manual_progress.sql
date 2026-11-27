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
