import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { AiToolName } from '../../types/planner';

/**
 * The assistant's controlled tool layer (spec §13). Two permission kinds:
 *
 * - READ tools run automatically on every turn against the *authenticated
 *   user's own* data (token-scoped Supabase client; RLS is the boundary).
 *   Their compact results are the ONLY personal context the model sees.
 * - WRITE tools never execute on the model's word: the orchestrator turns
 *   them into PROPOSALS, the user approves/rejects each one, and only an
 *   approved action executes through the real service functions (with
 *   their zod validation) — see assistant.service.ts.
 */

/** Request-scoped client: binds the caller's access token so every query
 * is RLS-scoped to that user. The anon key here is public by design; the
 * access token comes from the verified session (see the chat route). */
export function createUserScopedClient(supabaseUrl: string, anonKey: string, accessToken: string): SupabaseClient {
  return createClient(supabaseUrl, anonKey, {
    global: { headers: { authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false },
  });
}

/**
 * Verify a caller's access token with Supabase Auth (GET /auth/v1/user).
 *
 * Deliberately uses a CLEAN client — no global `authorization` header.
 * supabase-js builds the auth client's headers as
 * `{ Authorization: 'Bearer <key>', apikey, ...globalHeaders }` and
 * `getUser(jwt)` then sets `Authorization` again; a lowercase global
 * `authorization` survives alongside it, and fetch merges the two into
 * `"Bearer X, Bearer X"`, which Supabase rejects (every request 401'd).
 * The token MUST also be passed explicitly: `getUser()` with no argument
 * reads a stored session, which never exists server-side.
 */
export async function verifyAccessToken(
  supabaseUrl: string,
  anonKey: string,
  accessToken: string,
): Promise<{ id: string } | null> {
  const client = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data?.user) return null;
  return { id: data.user.id };
}

export interface ReadToolContext {
  today: string;
}

/* ------------------------------------------------------------------ */
/* Read tools                                                          */
/* ------------------------------------------------------------------ */

export interface ReadToolResult {
  name: string;
  data: Record<string, unknown>;
}

async function readActiveGoals(client: SupabaseClient): Promise<Record<string, unknown>> {
  const { data, error } = await client
    .from('goals')
    .select('id,title,category,priority,status,progress,target_date')
    .neq('status', 'completed')
    .neq('status', 'cancelled')
    .neq('status', 'archived')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return { goals: data ?? [] };
}

async function readOpenTasks(client: SupabaseClient): Promise<Record<string, unknown>> {
  const { data, error } = await client
    .from('tasks')
    .select('id,title,status,priority,due_date,due_time,category,goal_id')
    .in('status', ['todo', 'in_progress'])
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(30);
  if (error) throw error;
  return { tasks: data ?? [] };
}

async function readUpcomingEvents(client: SupabaseClient, ctx: ReadToolContext): Promise<Record<string, unknown>> {
  const { data, error } = await client
    .from('calendar_events')
    .select('id,title,start_time,end_time,all_day,category')
    .gte('start_time', new Date(`${ctx.today}T00:00:00`).toISOString())
    .order('start_time', { ascending: true })
    .limit(15);
  if (error) throw error;
  return { events: data ?? [] };
}

async function readHabitSummary(client: SupabaseClient, ctx: ReadToolContext): Promise<Record<string, unknown>> {
  const { data: habits, error: habitsError } = await client
    .from('habits')
    .select('id,name,frequency,target_days,active')
    .eq('active', true);
  if (habitsError) throw habitsError;
  const { data: recentEntries, error: entriesError } = await client
    .from('habit_entries')
    .select('habit_id,date,completed')
    .gte('date', ctx.today.slice(0, 8) + '01')
    .lte('date', ctx.today);
  if (entriesError) throw entriesError;
  const doneThisMonth = (habitId: string) =>
    (recentEntries ?? []).filter((e) => e.habit_id === habitId && e.completed).length;
  return {
    today: ctx.today,
    habits: (habits ?? []).map((h) => ({ ...h, completionsThisMonth: doneThisMonth(h.id) })),
  };
}

async function readProductivitySummary(client: SupabaseClient, ctx: ReadToolContext): Promise<Record<string, unknown>> {
  const since = new Date(`${ctx.today}T00:00:00`);
  since.setDate(since.getDate() - 6);
  const weekStart = since.toISOString().slice(0, 10);
  const { data: completed, error: tasksError } = await client
    .from('tasks')
    .select('id,completed_at')
    .eq('status', 'completed')
    .gte('completed_at', `${weekStart}T00:00:00.000Z`);
  if (tasksError) throw tasksError;
  const { data: overdue, error: overdueError } = await client
    .from('tasks')
    .select('id,title,due_date')
    .in('status', ['todo', 'in_progress'])
    .lt('due_date', ctx.today)
    .limit(10);
  if (overdueError) throw overdueError;
  const { data: activity, error: activityError } = await client
    .from('activity_logs')
    .select('type,created_at')
    .gte('created_at', `${weekStart}T00:00:00.000Z`)
    .order('created_at', { ascending: false })
    .limit(100);
  if (activityError) throw activityError;
  return {
    window: { from: weekStart, to: ctx.today },
    completedTasksThisWeek: (completed ?? []).length,
    overdueTasks: overdue ?? [],
    recentActivityCounts: (activity ?? []).reduce<Record<string, number>>((acc, entry) => {
      acc[entry.type] = (acc[entry.type] ?? 0) + 1;
      return acc;
    }, {}),
  };
}

async function readProfile(client: SupabaseClient): Promise<Record<string, unknown>> {
  const { data, error } = await client.from('profiles').select('name,email,time_format').maybeSingle();
  if (error) throw error;
  return { profile: data ?? null };
}

/** All read tools, in the order their results enter the context. */
export async function gatherReadContext(client: SupabaseClient, today: string): Promise<Record<string, unknown>> {
  const ctx: ReadToolContext = { today };
  const results: Record<string, unknown> = {};
  const readers: Array<[string, () => Promise<Record<string, unknown>>]> = [
    ['profile', () => readProfile(client)],
    ['active_goals', () => readActiveGoals(client)],
    ['open_tasks', () => readOpenTasks(client)],
    ['upcoming_events', () => readUpcomingEvents(client, ctx)],
    ['habit_summary', () => readHabitSummary(client, ctx)],
    ['productivity_summary', () => readProductivitySummary(client, ctx)],
  ];
  for (const [name, run] of readers) {
    try {
      results[name] = await run();
    } catch (error) {
      // A failing read tool must not break the whole turn: record the
      // failure honestly so the model (and the audit trail) sees it.
      results[name] = { error: error instanceof Error ? error.message : 'read failed' };
    }
  }
  return results;
}

/* ------------------------------------------------------------------ */
/* Write tools (proposal-only)                                         */
/* ------------------------------------------------------------------ */

export interface WriteToolSpec {
  name: AiToolName;
  description: string;
  /** The EXACT zod schema the service will enforce at execution time.
   * Proposals that fail this schema are rejected before persistence. */
  argsSchema: z.ZodType<Record<string, unknown>>;
}

export const WRITE_TOOLS: Record<AiToolName, WriteToolSpec> = {
  create_task: {
    name: 'create_task',
    description: 'Create a task for the user (title, description, status, priority, category, dueDate, dueTime, goalId).',
    argsSchema: z.object({
      title: z.string().min(1).max(200),
      description: z.string().max(2000).optional().default(''),
      status: z.enum(['todo', 'in_progress', 'completed']).optional().default('todo'),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
      category: z.string().min(1).max(50).optional().default('General'),
      dueDate: z.string().nullable().optional().default(null),
      dueTime: z.string().nullable().optional().default(null),
      goalId: z.string().nullable().optional().default(null),
    }),
  },
  create_goal: {
    name: 'create_goal',
    description: 'Create a goal for the user (title, description, category, priority, startDate, targetDate).',
    argsSchema: z.object({
      title: z.string().min(1).max(200),
      description: z.string().max(2000).optional().default(''),
      category: z.enum(['academic', 'career', 'personal_development', 'health_fitness', 'financial', 'other']).optional().default('other'),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
      startDate: z.string().nullable().optional().default(null),
      targetDate: z.string().nullable().optional().default(null),
    }),
  },
  create_milestone: {
    name: 'create_milestone',
    description: 'Add a milestone to an existing goal (goalId, title, dueDate).',
    argsSchema: z.object({
      goalId: z.string().uuid(),
      title: z.string().min(1).max(200),
      dueDate: z.string().nullable().optional().default(null),
    }),
  },
  update_task: {
    name: 'update_task',
    description: 'Update one of the user’s existing tasks (taskId plus the fields to change).',
    argsSchema: z.object({
      taskId: z.string().uuid(),
      title: z.string().min(1).max(200).optional(),
      description: z.string().max(2000).optional(),
      status: z.enum(['todo', 'in_progress', 'completed', 'cancelled']).optional(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
      dueDate: z.string().nullable().optional(),
      dueTime: z.string().nullable().optional(),
    }),
  },
  create_calendar_event: {
    name: 'create_calendar_event',
    description: 'Create a calendar event (title, description, category, startTime ISO, endTime ISO, allDay).',
    argsSchema: z.object({
      title: z.string().min(1).max(200),
      description: z.string().max(2000).optional().default(''),
      category: z.string().min(1).max(50).optional().default('General'),
      startTime: z.string(),
      endTime: z.string(),
      allDay: z.boolean().optional().default(false),
    }),
  },
};

/** Description block for the system prompt: the model may PROPOSE these,
 * and must emit them in the documented JSON block format. */
export function writeToolsPrompt(): string {
  return Object.values(WRITE_TOOLS)
    .map((tool) => `- ${tool.name}: ${tool.description}`)
    .join('\n');
}
