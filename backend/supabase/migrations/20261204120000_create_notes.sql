/*
# Create notes

Adds the personal notes table (spec Module 08 — Personal Notes & Knowledge).

1. New Tables
- `notes`: personal notes with a title, a Markdown body, a free-form
  category, pinned and archived flags, a tags text array (search/filter),
  and optional links to a goal or a task (spec: "Associate notes with
  goals / tasks / events" — events arrive with the calendar module).

2. Modified Tables
- None.

3. Security
- Row level security is enabled. Only `authenticated` is granted access
  and every policy restricts each row to its owner (`auth.uid() = user_id`),
  mirroring migration 3's pattern for habits/routines.
- Supabase's default privileges grant ALL on every new table in the public
  schema to `anon`, so all grants are revoked for `anon` (least privilege,
  same as migrations 2 and 3; RLS would block anon anyway — no anon policy).

4. Important Notes
- Deleting a goal or task NULLs the note's link (`ON DELETE SET NULL`) —
  the note itself is kept, mirroring tasks.goal_id.
- The service layer maintains `updated_at` on every update (same pattern
  as the other domain tables; there is no trigger elsewhere either).
- Tag count (<= 20) is enforced by CHECK; per-tag length and trimming are
  enforced by the zod schema in backend/lib/validation.ts (mirroring how
  other free-form columns split the work between DB and service).
- A GIN index on `tags` supports `.contains('tags', [tag])` filters.
- Re-running this file is safe (IF NOT EXISTS / DROP POLICY IF EXISTS).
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

-- See the security note above: Supabase grants ALL on new public tables to
-- anon by default; revoke to match migrations 2 and 3.
REVOKE ALL ON notes FROM anon;

DROP POLICY IF EXISTS "own_select_notes" ON notes;
CREATE POLICY "own_select_notes" ON notes FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_insert_notes" ON notes;
CREATE POLICY "own_insert_notes" ON notes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_update_notes" ON notes;
CREATE POLICY "own_update_notes" ON notes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "own_delete_notes" ON notes;
CREATE POLICY "own_delete_notes" ON notes FOR DELETE TO authenticated USING (auth.uid() = user_id);

NOTIFY pgrst, 'reload schema';
