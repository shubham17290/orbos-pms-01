import { getSupabase } from '@/lib/supabase';
import type { Goal, GoalCategory, GoalStatus, Priority } from '@/types/planner';
import { ensureOk, unwrap } from '@/services/result';
import { mapGoal, mapMilestone, type GoalRow, type MilestoneRow } from '@/services/mappers';

const GOAL_SELECT = '*, goal_milestones(*)';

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

function toGoalColumns(input: Partial<GoalInput> & { progress?: number }) {
  const columns: Record<string, unknown> = {};
  if (input.title !== undefined) columns.title = input.title;
  if (input.description !== undefined) columns.description = input.description;
  if (input.category !== undefined) columns.category = input.category;
  if (input.priority !== undefined) columns.priority = input.priority;
  if (input.status !== undefined) columns.status = input.status;
  if (input.startDate !== undefined) columns.start_date = input.startDate;
  if (input.targetDate !== undefined) columns.target_date = input.targetDate;
  if (input.progress !== undefined) columns.progress = input.progress;
  columns.updated_at = new Date().toISOString();
  return columns;
}

export async function fetchGoals(): Promise<Goal[]> {
  const result = await getSupabase()
    .from('goals')
    .select(GOAL_SELECT)
    .order('created_at', { ascending: false });
  return unwrap({ data: result.data as GoalRow[] | null, error: result.error }).map(mapGoal);
}

export async function fetchGoal(id: string): Promise<Goal | null> {
  const result = await getSupabase().from('goals').select(GOAL_SELECT).eq('id', id).maybeSingle();
  if (result.error) throw new Error(result.error.message);
  return result.data ? mapGoal(result.data as GoalRow) : null;
}

export async function createGoal(input: GoalInput): Promise<Goal> {
  const result = await getSupabase()
    .from('goals')
    .insert(toGoalColumns(input))
    .select(GOAL_SELECT)
    .single();
  return mapGoal(unwrap({ data: result.data as GoalRow | null, error: result.error }));
}

export async function updateGoal(id: string, patch: GoalPatch): Promise<void> {
  const result = await getSupabase().from('goals').update(toGoalColumns(patch)).eq('id', id);
  ensureOk(result);
}

export async function deleteGoal(id: string): Promise<void> {
  const result = await getSupabase().from('goals').delete().eq('id', id);
  ensureOk(result);
}

export async function createMilestone(goalId: string, title: string, dueDate: string | null, position: number) {
  const result = await getSupabase()
    .from('goal_milestones')
    .insert({ goal_id: goalId, title, due_date: dueDate, position })
    .select('*')
    .single();
  return mapMilestone(unwrap({ data: result.data as MilestoneRow | null, error: result.error }));
}

export async function updateMilestone(
  id: string,
  patch: { title?: string; dueDate?: string | null; completed?: boolean },
): Promise<void> {
  const columns: Record<string, unknown> = {};
  if (patch.title !== undefined) columns.title = patch.title;
  if (patch.dueDate !== undefined) columns.due_date = patch.dueDate;
  if (patch.completed !== undefined) columns.completed = patch.completed;
  const result = await getSupabase().from('goal_milestones').update(columns).eq('id', id);
  ensureOk(result);
}

export async function deleteMilestone(id: string): Promise<void> {
  const result = await getSupabase().from('goal_milestones').delete().eq('id', id);
  ensureOk(result);
}
