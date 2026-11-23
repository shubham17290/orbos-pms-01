import { requireUserId } from '../lib/current-user';
import { NotFoundError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  assertTargetOnOrAfterStart,
  goalInputSchema,
  goalPatchSchema,
  milestoneInputSchema,
  milestonePatchSchema,
  parseInput,
  uuidSchema,
} from '../lib/validation';
import type { Goal, GoalCategory, GoalStatus, Milestone, Priority } from '../types/planner';
import { logActivityBestEffort } from './activity.service';
import { mapGoal, mapMilestone, type GoalRow, type MilestoneRow } from './mappers';
import { toApiError, unwrap } from './result';

export interface GoalInput {
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  startDate: string | null;
  targetDate: string | null;
}

export interface GoalPatch extends Partial<GoalInput> {
  progress?: number;
}

async function fetchGoalRow(id: string, userId: string): Promise<GoalRow | null> {
  const { data, error } = await getSupabase()
    .from('goals')
    .select('*, goal_milestones(*)')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as GoalRow | null) ?? null;
}

async function requireGoalRow(id: string, userId: string): Promise<GoalRow> {
  const row = await fetchGoalRow(id, userId);
  if (!row) throw new NotFoundError('Goal', id);
  return row;
}

async function fetchMilestoneRow(id: string, userId: string): Promise<MilestoneRow | null> {
  const { data, error } = await getSupabase()
    .from('goal_milestones')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as MilestoneRow | null) ?? null;
}

/**
 * Single source of truth for milestone-derived progress. Called after every
 * milestone create/toggle/delete. Goals without milestones keep their manual
 * progress. Archived goals keep their status; active and completed goals move
 * between each other on progress (100% completes, below 100% reopens).
 */
async function recalcGoalProgress(goalId: string, userId: string): Promise<void> {
  const goal = await requireGoalRow(goalId, userId);
  const milestones = goal.goal_milestones ?? [];
  if (milestones.length === 0) return;
  const done = milestones.filter((m) => m.completed).length;
  const progress = Math.round((done / milestones.length) * 100);
  const update: Record<string, unknown> = {
    progress,
    updated_at: new Date().toISOString(),
  };
  let justCompleted = false;
  if (goal.status !== 'archived') {
    const status = progress === 100 ? 'completed' : 'active';
    update.status = status;
    justCompleted = status === 'completed' && goal.status !== 'completed';
  }
  const { error } = await getSupabase()
    .from('goals')
    .update(update)
    .eq('id', goalId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
  if (justCompleted) {
    await logActivityBestEffort({
      type: 'goal_completed',
      entityType: 'goal',
      entityId: goalId,
      title: `Completed goal "${goal.title}"`,
      description: goal.description || null,
    });
  }
}

export async function fetchGoals(): Promise<Goal[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('goals')
      .select('*, goal_milestones(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as GoalRow[];
  return rows.map(mapGoal);
}

export async function fetchGoal(id: string): Promise<Goal | null> {
  const goalId = parseInput(uuidSchema, id, 'Goal id');
  const userId = await requireUserId();
  const row = await fetchGoalRow(goalId, userId);
  return row ? mapGoal(row) : null;
}

export async function createGoal(input: GoalInput): Promise<Goal> {
  const values = parseInput(goalInputSchema, input, 'Goal');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('goals')
      .insert({
        user_id: userId,
        title: values.title,
        description: values.description,
        category: values.category,
        priority: values.priority,
        status: values.status,
        start_date: values.startDate,
        target_date: values.targetDate,
        progress: 0,
      })
      .select('*, goal_milestones(*)')
      .single(),
  ) as GoalRow;
  const goal = mapGoal(row);
  await logActivityBestEffort({
    type: 'goal_created',
    entityType: 'goal',
    entityId: goal.id,
    title: `Created goal "${goal.title}"`,
    description: `${goal.category} goal with target date ${goal.targetDate ?? 'not set'}`,
  });
  return goal;
}

export async function updateGoal(id: string, patch: GoalPatch): Promise<void> {
  const goalId = parseInput(uuidSchema, id, 'Goal id');
  const values = parseInput(goalPatchSchema, patch, 'Goal');
  const userId = await requireUserId();
  const current = await requireGoalRow(goalId, userId);
  const startDate = values.startDate !== undefined ? values.startDate : current.start_date;
  const targetDate = values.targetDate !== undefined ? values.targetDate : current.target_date;
  assertTargetOnOrAfterStart(startDate, targetDate);
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.title !== undefined) update.title = values.title;
  if (values.description !== undefined) update.description = values.description;
  if (values.category !== undefined) update.category = values.category;
  if (values.priority !== undefined) update.priority = values.priority;
  if (values.startDate !== undefined) update.start_date = values.startDate;
  if (values.targetDate !== undefined) update.target_date = values.targetDate;
  if (values.progress !== undefined) {
    update.progress = values.progress;
    if (values.status === undefined && current.status !== 'archived') {
      if (values.progress === 100 && current.status === 'active') update.status = 'completed';
      else if (values.progress < 100 && current.status === 'completed') update.status = 'active';
    }
  }
  if (values.status !== undefined) update.status = values.status;
  if (Object.keys(update).length > 1) {
    const { error } = await getSupabase()
      .from('goals')
      .update(update)
      .eq('id', goalId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
  if (update.status === 'completed' && current.status !== 'completed') {
    await logActivityBestEffort({
      type: 'goal_completed',
      entityType: 'goal',
      entityId: goalId,
      title: `Completed goal "${current.title}"`,
      description: current.description || null,
    });
  }
}

export async function deleteGoal(id: string): Promise<void> {
  const goalId = parseInput(uuidSchema, id, 'Goal id');
  const userId = await requireUserId();
  await requireGoalRow(goalId, userId);
  const { error } = await getSupabase()
    .from('goals')
    .delete()
    .eq('id', goalId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
  // Milestones are removed by the foreign key (ON DELETE CASCADE); the goal's
  // tasks are kept and unlinked (ON DELETE SET NULL), per the schema design.
}

export async function createMilestone(input: {
  goalId: string;
  title: string;
  dueDate: string | null;
}): Promise<Milestone> {
  const values = parseInput(milestoneInputSchema, input, 'Milestone');
  const userId = await requireUserId();
  const goal = await requireGoalRow(values.goalId, userId);
  const siblings = goal.goal_milestones ?? [];
  const position = siblings.length > 0 ? Math.max(...siblings.map((m) => m.position)) + 1 : 1;
  const row = unwrap(
    await getSupabase()
      .from('goal_milestones')
      .insert({
        user_id: userId,
        goal_id: values.goalId,
        title: values.title,
        due_date: values.dueDate,
        position,
      })
      .select('*')
      .single(),
  ) as MilestoneRow;
  await recalcGoalProgress(values.goalId, userId);
  return mapMilestone(row);
}

export async function updateMilestone(
  id: string,
  patch: { title?: string; dueDate?: string | null; completed?: boolean },
): Promise<void> {
  const milestoneId = parseInput(uuidSchema, id, 'Milestone id');
  const values = parseInput(milestonePatchSchema, patch, 'Milestone');
  const userId = await requireUserId();
  const current = await fetchMilestoneRow(milestoneId, userId);
  if (!current) throw new NotFoundError('Milestone', milestoneId);
  const update: Record<string, unknown> = {};
  if (values.title !== undefined) update.title = values.title;
  if (values.dueDate !== undefined) update.due_date = values.dueDate;
  if (values.completed !== undefined) update.completed = values.completed;
  if (Object.keys(update).length > 0) {
    const { error } = await getSupabase()
      .from('goal_milestones')
      .update(update)
      .eq('id', milestoneId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
  if (values.completed !== undefined && values.completed !== current.completed) {
    await recalcGoalProgress(current.goal_id, userId);
  }
}

export async function deleteMilestone(id: string): Promise<void> {
  const milestoneId = parseInput(uuidSchema, id, 'Milestone id');
  const userId = await requireUserId();
  const current = await fetchMilestoneRow(milestoneId, userId);
  if (!current) throw new NotFoundError('Milestone', milestoneId);
  const { error } = await getSupabase()
    .from('goal_milestones')
    .delete()
    .eq('id', milestoneId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
  await recalcGoalProgress(current.goal_id, userId);
}
