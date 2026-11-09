import { getSupabase } from '@/lib/supabase';
import type { Priority, Task, TaskStatus } from '@/types/planner';
import { ensureOk, unwrap } from '@/services/result';
import { mapTask, type TaskRow } from '@/services/mappers';

export interface TaskInput {
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  dueDate: string | null;
  dueTime: string | null;
  goalId: string | null;
  parentTaskId?: string | null;
}

export type TaskPatch = Partial<TaskInput>;

function toTaskColumns(input: TaskPatch) {
  const columns: Record<string, unknown> = {};
  if (input.title !== undefined) columns.title = input.title;
  if (input.description !== undefined) columns.description = input.description;
  if (input.priority !== undefined) columns.priority = input.priority;
  if (input.category !== undefined) columns.category = input.category;
  if (input.dueDate !== undefined) columns.due_date = input.dueDate;
  if (input.dueTime !== undefined) columns.due_time = input.dueTime;
  if (input.goalId !== undefined) columns.goal_id = input.goalId;
  if (input.parentTaskId !== undefined) columns.parent_task_id = input.parentTaskId;
  if (input.status !== undefined) {
    columns.status = input.status;
    columns.completed_at = input.status === 'completed' ? new Date().toISOString() : null;
  }
  columns.updated_at = new Date().toISOString();
  return columns;
}

export async function fetchTasks(): Promise<Task[]> {
  const result = await getSupabase().from('tasks').select('*').order('created_at', { ascending: false });
  return unwrap({ data: result.data as TaskRow[] | null, error: result.error }).map(mapTask);
}

export async function createTask(input: TaskInput): Promise<Task> {
  const result = await getSupabase().from('tasks').insert(toTaskColumns(input)).select('*').single();
  return mapTask(unwrap({ data: result.data as TaskRow | null, error: result.error }));
}

export async function updateTask(id: string, patch: TaskPatch): Promise<void> {
  const result = await getSupabase().from('tasks').update(toTaskColumns(patch)).eq('id', id);
  ensureOk(result);
}

export async function deleteTask(id: string): Promise<void> {
  const result = await getSupabase().from('tasks').delete().eq('id', id);
  ensureOk(result);
}
