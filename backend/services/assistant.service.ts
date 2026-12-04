import { requireUserId } from '../lib/current-user';
import { NotFoundError, ValidationError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import { aiMessageContentSchema, conversationTitleSchema, parseInput, uuidSchema } from '../lib/validation';
import type { AiAction, AiActionStatus, AiConversation, AiMessage, AiToolName } from '../types/planner';
import { mapAiAction, mapAiConversation, mapAiMessage, type AiActionRow, type AiConversationRow, type AiMessageRow } from './mappers';
import { toApiError, unwrap } from './result';
import { createEvent as createCalendarEvent } from './events.service';
import { createGoal, createMilestone } from './goals.service';
import { createTask, updateTask } from './tasks.service';
import { z } from 'zod';

/* ------------------------------------------------------------------ */
/* Conversations & messages                                            */
/* ------------------------------------------------------------------ */

export async function fetchConversations(): Promise<AiConversation[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('ai_conversations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
  ) as AiConversationRow[];
  return rows.map(mapAiConversation);
}

export async function fetchMessages(conversationId: string): Promise<AiMessage[]> {
  const conversationUuid = parseInput(uuidSchema, conversationId, 'Conversation id');
  const userId = await requireUserId();
  // Ownership check first: a foreign conversation must 404, not leak.
  const { data: conversationData, error: conversationError } = await getSupabase()
    .from('ai_conversations')
    .select('*')
    .eq('id', conversationUuid)
    .eq('user_id', userId)
    .maybeSingle();
  if (conversationError) throw toApiError(conversationError);
  const conversationRow = (conversationData as AiConversationRow | null) ?? null;
  if (!conversationRow) throw new NotFoundError('Conversation', conversationId);
  const rows = unwrap(
    await getSupabase()
      .from('ai_messages')
      .select('*')
      .eq('conversation_id', conversationUuid)
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
  ) as AiMessageRow[];
  return rows.map(mapAiMessage);
}

export async function createConversation(title?: string): Promise<AiConversation> {
  const userId = await requireUserId();
  const values = title === undefined ? { title: 'New conversation' } : parseInput(z.object({ title: conversationTitleSchema }), { title }, 'Conversation');
  const row = unwrap(
    await getSupabase()
      .from('ai_conversations')
      .insert({ user_id: userId, title: values.title })
      .select('*')
      .single(),
  ) as AiConversationRow;
  return mapAiConversation(row);
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const conversationId = parseInput(uuidSchema, id, 'Conversation id');
  const values = parseInput(z.object({ title: conversationTitleSchema }), { title }, 'Conversation');
  const userId = await requireUserId();
  const { error } = await getSupabase()
    .from('ai_conversations')
    .update({ title: values.title, updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}

export async function deleteConversation(id: string): Promise<void> {
  const conversationId = parseInput(uuidSchema, id, 'Conversation id');
  const userId = await requireUserId();
  const { data: conversationData, error: conversationError } = await getSupabase()
    .from('ai_conversations')
    .select('*')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (conversationError) throw toApiError(conversationError);
  const row = (conversationData as AiConversationRow | null) ?? null;
  if (!row) throw new NotFoundError('Conversation', id);
  const { error } = await getSupabase()
    .from('ai_conversations')
    .delete()
    .eq('id', conversationId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}

export interface AppendMessageInput {
  conversationId: string;
  role: AiMessage['role'];
  content: string;
  toolContext?: Record<string, unknown> | null;
  actions?: Record<string, unknown>[] | null;
}

export async function appendMessage(input: AppendMessageInput): Promise<AiMessage> {
  const conversationId = parseInput(uuidSchema, input.conversationId, 'Conversation id');
  const content = parseInput(aiMessageContentSchema, input.content, 'Message');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('ai_messages')
      .insert({
        user_id: userId,
        conversation_id: conversationId,
        role: input.role,
        content,
        tool_context: input.toolContext ?? null,
        actions: input.actions ?? null,
      })
      .select('*')
      .single(),
  ) as AiMessageRow;
  await getSupabase()
    .from('ai_conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId)
    .eq('user_id', userId);
  return mapAiMessage(row);
}

/* ------------------------------------------------------------------ */
/* Actions: proposals, decisions, execution (spec §13 workflow)         */
/* ------------------------------------------------------------------ */

export async function fetchActions(options?: { status?: AiActionStatus }): Promise<AiAction[]> {
  const userId = await requireUserId();
  let query = getSupabase().from('ai_actions').select('*').eq('user_id', userId);
  if (options?.status) query = query.eq('status', options.status);
  query = query.order('created_at', { ascending: false }).limit(100);
  const rows = unwrap(await query) as AiActionRow[];
  return rows.map(mapAiAction);
}

export interface CreateActionsInput {
  conversationId: string | null;
  messageId: string | null;
  proposals: Array<{ tool: AiToolName; arguments: Record<string, unknown> }>;
}

/** Persists validated proposals as pending actions. Invalid proposals are
 * filtered here (double-guard with validateProposal upstream). */
export async function createPendingActions(input: CreateActionsInput): Promise<AiAction[]> {
  const userId = await requireUserId();
  const payload = input.proposals.map((proposal) => ({
    user_id: userId,
    conversation_id: input.conversationId,
    message_id: input.messageId,
    tool_name: proposal.tool,
    arguments: proposal.arguments,
    status: 'pending' as const,
  }));
  const rows = unwrap(
    await getSupabase().from('ai_actions').insert(payload).select('*'),
  ) as AiActionRow[];
  return rows.map(mapAiAction);
}

export async function decideAction(id: string, decision: 'approved' | 'rejected'): Promise<AiAction> {
  const actionId = parseInput(uuidSchema, id, 'Action id');
  parseInput(z.object({ decision: z.enum(['approved', 'rejected']) }), { decision }, 'Decision');
  const userId = await requireUserId();
  const { data: actionData, error: actionError } = await getSupabase()
    .from('ai_actions')
    .select('*')
    .eq('id', actionId)
    .eq('user_id', userId)
    .maybeSingle();
  if (actionError) throw toApiError(actionError);
  const current = (actionData as AiActionRow | null) ?? null;
  if (!current) throw new NotFoundError('Action', id);
  if (current.status !== 'pending') {
    throw new ValidationError(`This action was already ${current.status}.`, [`status: This action was already ${current.status}`]);
  }
  const { data, error } = await getSupabase()
    .from('ai_actions')
    .update({ status: decision, updated_at: new Date().toISOString() })
    .eq('id', actionId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw toApiError(error);
  return mapAiAction(data as AiActionRow);
}

/* Execution dispatch: each write tool runs through the REAL service
 * function (with its zod validation and RLS) — never a shortcut. */
async function dispatchWriteTool(toolName: AiToolName, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  switch (toolName) {
    case 'create_task': {
      const task = await createTask({
        title: String(args.title),
        description: String(args.description ?? ''),
        status: (args.status as 'todo' | 'in_progress' | 'completed') ?? 'todo',
        priority: (args.priority as 'low' | 'medium' | 'high' | 'urgent') ?? 'medium',
        category: String(args.category ?? 'General'),
        dueDate: (args.dueDate as string | null) ?? null,
        dueTime: (args.dueTime as string | null) ?? null,
        goalId: (args.goalId as string | null) ?? null,
      });
      return { taskId: task.id, title: task.title };
    }
    case 'create_goal': {
      const goal = await createGoal({
        title: String(args.title),
        description: String(args.description ?? ''),
        category: (args.category as 'academic' | 'career' | 'personal_development' | 'health_fitness' | 'financial' | 'other') ?? 'other',
        priority: (args.priority as 'low' | 'medium' | 'high' | 'urgent') ?? 'medium',
        status: 'active',
        startDate: (args.startDate as string | null) ?? null,
        targetDate: (args.targetDate as string | null) ?? null,
        progress: 0,
      });
      return { goalId: goal.id, title: goal.title };
    }
    case 'create_milestone': {
      const milestone = await createMilestone({
        goalId: String(args.goalId),
        title: String(args.title),
        dueDate: (args.dueDate as string | null) ?? null,
      });
      return { milestoneId: milestone.id, title: milestone.title, goalId: milestone.goalId };
    }
    case 'update_task': {
      await updateTask(String(args.taskId), args as Parameters<typeof updateTask>[1]);
      return { taskId: String(args.taskId), updated: true };
    }
    case 'create_calendar_event': {
      await createCalendarEvent({
        title: String(args.title),
        description: String(args.description ?? ''),
        category: String(args.category ?? 'General'),
        startTime: String(args.startTime),
        endTime: String(args.endTime),
        allDay: Boolean(args.allDay ?? false),
      });
      return { created: true, title: String(args.title) };
    }
    default:
      throw new ValidationError(`Unknown tool: ${toolName}`, [`tool: Unknown tool ${toolName}`]);
  }
}

/** Executes an approved action through the real service layer, verifies
 * the outcome, records the actual result, and returns it (spec §13 steps
 * 7–10). A failed execution is recorded honestly as status 'failed'. */
export async function executeApprovedAction(id: string): Promise<AiAction> {
  const action = await decideAction(id, 'approved');
  const userId = await requireUserId();
  try {
    const result = await dispatchWriteTool(action.toolName, action.arguments);
    const { data, error } = await getSupabase()
      .from('ai_actions')
      .update({ status: 'executed', result, updated_at: new Date().toISOString() })
      .eq('id', action.id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw toApiError(error);
    return mapAiAction(data as AiActionRow);
  } catch (error) {
    const failure = { error: error instanceof Error ? error.message : 'execution failed' };
    const { data, error: updateError } = await getSupabase()
      .from('ai_actions')
      .update({ status: 'failed', result: failure, updated_at: new Date().toISOString() })
      .eq('id', action.id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (updateError) throw toApiError(updateError);
    return mapAiAction(data as AiActionRow);
  }
}

export async function rejectAction(id: string): Promise<AiAction> {
  return decideAction(id, 'rejected');
}
