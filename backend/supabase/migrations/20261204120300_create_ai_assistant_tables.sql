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
