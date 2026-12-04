import { requireUserId } from '../lib/current-user';
import { advanceDate, shouldSpawnNext } from '../lib/recurrence';
import { NotFoundError, ValidationError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  parseInput,
  taskInputSchema,
  taskPatchSchema,
  uuidSchema,
} from '../lib/validation';
import type { Priority, RecurrenceRule, Task, TaskStatus } from '../types/planner';
import { logActivityBestEffort } from './activity.service';
import { mapTask, type TaskRow } from './mappers';
import { toApiError, unwrap } from './result';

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
  recurrence?: RecurrenceRule | null;
}

export type TaskPatch = Partial<TaskInput>;

async function fetchTaskRow(id: string, userId: string): Promise<TaskRow | null> {
  const { data, error } = await getSupabase()
    .from('tasks')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as TaskRow | null) ?? null;
}

async function requireTaskRow(id: string, userId: string): Promise<TaskRow> {
  const row = await fetchTaskRow(id, userId);
  if (!row) throw new NotFoundError('Task', id);
  return row;
}

async function assertGoalExists(goalId: string, userId: string): Promise<void> {
  const { data, error } = await getSupabase()
    .from('goals')
    .select('id')
    .eq('id', goalId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  if (!data) throw new NotFoundError('Goal', goalId);
}

/** Rejects a parent that would make the task its own ancestor. */
async function assertNoParentCycle(
  taskId: string,
  parentTaskId: string,
  userId: string,
): Promise<void> {
  if (parentTaskId === taskId) {
    throw new ValidationError('A task cannot be its own parent.');
  }
  let cursor: string | null = parentTaskId;
  for (let steps = 0; steps < 100 && cursor; steps += 1) {
    if (cursor === taskId) {
      throw new ValidationError('This parent would create a circular subtask chain.');
    }
    const row = await fetchTaskRow(cursor, userId);
    cursor = row?.parent_task_id ?? null;
  }
}

export async function fetchTasks(): Promise<Task[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as TaskRow[];
  return rows.map(mapTask);
}

export async function fetchTask(id: string): Promise<Task | null> {
  const taskId = parseInput(uuidSchema, id, 'Task id');
  const userId = await requireUserId();
  const row = await fetchTaskRow(taskId, userId);
  return row ? mapTask(row) : null;
}

export async function createTask(input: TaskInput): Promise<Task> {
  const values = parseInput(taskInputSchema, input, 'Task');
  const userId = await requireUserId();
  if (values.goalId) await assertGoalExists(values.goalId, userId);
  if (values.parentTaskId) await requireTaskRow(values.parentTaskId, userId);
  const now = new Date().toISOString();
  const row = unwrap(
    await getSupabase()
      .from('tasks')
      .insert({
        user_id: userId,
        title: values.title,
        description: values.description,
        status: values.status,
        priority: values.priority,
        category: values.category,
        due_date: values.dueDate,
        due_time: values.dueTime,
        goal_id: values.goalId,
        parent_task_id: values.parentTaskId ?? null,
        recurrence: values.recurrence ?? null,
        completed_at: values.status === 'completed' ? now : null,
      })
      .select('*')
      .single(),
  ) as TaskRow;
  const task = mapTask(row);
  // L1: `task_created` was defined but never logged, so the Activity feed
  // could never show a task being created.
  await logActivityBestEffort({
    type: 'task_created',
    entityType: 'task',
    entityId: task.id,
    title: `Created task "${task.title}"`,
    description: task.description || null,
  });
  if (task.status === 'completed') {
    await logActivityBestEffort({
      type: 'task_completed',
      entityType: 'task',
      entityId: task.id,
      title: `Completed task "${task.title}"`,
      description: task.description || null,
    });
  }
  return task;
}

export async function updateTask(id: string, patch: TaskPatch): Promise<void> {
  const taskId = parseInput(uuidSchema, id, 'Task id');
  const values = parseInput(taskPatchSchema, patch, 'Task');
  const userId = await requireUserId();
  const current = await requireTaskRow(taskId, userId);
  if (values.goalId) await assertGoalExists(values.goalId, userId);
  if (values.parentTaskId) {
    await requireTaskRow(values.parentTaskId, userId);
    await assertNoParentCycle(taskId, values.parentTaskId, userId);
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.title !== undefined) update.title = values.title;
  if (values.description !== undefined) update.description = values.description;
  if (values.priority !== undefined) update.priority = values.priority;
  if (values.category !== undefined) update.category = values.category;
  if (values.dueDate !== undefined) update.due_date = values.dueDate;
  if (values.dueTime !== undefined) update.due_time = values.dueTime;
  if (values.goalId !== undefined) update.goal_id = values.goalId;
  if (values.parentTaskId !== undefined) update.parent_task_id = values.parentTaskId;
  if (values.recurrence !== undefined) update.recurrence = values.recurrence;
  let completedNow = false;
  if (values.status !== undefined && values.status !== current.status) {
    update.status = values.status;
    update.completed_at = values.status === 'completed' ? new Date().toISOString() : null;
    completedNow = values.status === 'completed';
  }
  if (Object.keys(update).length > 1) {
    const { error } = await getSupabase()
      .from('tasks')
      .update(update)
      .eq('id', taskId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
  if (completedNow) {
    await logActivityBestEffort({
      type: 'task_completed',
      entityType: 'task',
      entityId: taskId,
      title: `Completed task "${current.title}"`,
      description: current.description || null,
    });
    // Recurring task: spawn the next occurrence (spec Module 5). The
    // spawned task keeps the same fields and recurrence rule; its due
    // date advances by the rule (from the old due date, or today when
    // the task had none). Best-effort: a failed spawn must not fail the
    // completion itself.
    const effectiveRecurrence = values.recurrence !== undefined ? values.recurrence : current.recurrence;
    if (shouldSpawnNext(effectiveRecurrence)) {
      const baseDate = current.due_date ?? new Date().toISOString().slice(0, 10);
      const nextDue = advanceDate(baseDate, effectiveRecurrence);
      try {
        await getSupabase()
          .from('tasks')
          .insert({
            user_id: userId,
            title: current.title,
            description: current.description,
            status: 'todo',
            priority: current.priority,
            category: current.category,
            due_date: nextDue,
            due_time: current.due_time,
            goal_id: current.goal_id,
            parent_task_id: current.parent_task_id,
            recurrence: effectiveRecurrence,
            completed_at: null,
          });
      } catch (spawnError) {
        console.error('Failed to spawn the next recurring occurrence', spawnError);
      }
    }
  }
}

export async function deleteTask(id: string): Promise<void> {
  const taskId = parseInput(uuidSchema, id, 'Task id');
  const userId = await requireUserId();
  await requireTaskRow(taskId, userId);
  const { error } = await getSupabase()
    .from('tasks')
    .delete()
    .eq('id', taskId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}
