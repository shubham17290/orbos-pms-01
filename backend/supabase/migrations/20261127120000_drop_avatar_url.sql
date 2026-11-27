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
