import { requireUserId } from '../lib/current-user';
import { ApiError, NotFoundError, ValidationError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  parseInput,
  routineActivityInputSchema,
  routineActivityPatchSchema,
  routineInputSchema,
  routinePatchSchema,
  uuidSchema,
} from '../lib/validation';
import type { Routine, RoutineActivity } from '../types/planner';
import { logActivityBestEffort } from './activity.service';
import {
  mapRoutine,
  type RoutineActivityRow,
  type RoutineRow,
} from './mappers';
import { toApiError, unwrap } from './result';

export interface RoutineActivityInput {
  title: string;
  durationMinutes: number;
}

export interface RoutineInput {
  name: string;
  description: string;
  active: boolean;
  // M5: at least one activity is required (routineInputSchema enforces it).
  activities: RoutineActivityInput[];
}

export type RoutinePatch = Partial<RoutineInput> & { active?: boolean };

async function fetchRoutineRow(id: string, userId: string): Promise<RoutineRow | null> {
  const { data, error } = await getSupabase()
    .from('routines')
    .select('*, routine_activities(*)')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as RoutineRow | null) ?? null;
}

async function requireRoutineRow(id: string, userId: string): Promise<RoutineRow> {
  const row = await fetchRoutineRow(id, userId);
  if (!row) throw new NotFoundError('Routine', id);
  return row;
}

async function fetchRoutineActivityRow(id: string, userId: string): Promise<RoutineActivityRow | null> {
  const { data, error } = await getSupabase()
    .from('routine_activities')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as RoutineActivityRow | null) ?? null;
}

async function touchRoutine(id: string, userId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('routines')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}

async function insertActivities(
  routineId: string,
  userId: string,
  activities: RoutineActivityInput[],
): Promise<void> {
  if (activities.length === 0) return;
  const { error } = await getSupabase().from('routine_activities').insert(
    activities.map((activity, index) => ({
      user_id: userId,
      routine_id: routineId,
      title: activity.title,
      duration_minutes: activity.durationMinutes,
      order: index + 1,
    })),
  );
  if (error) throw toApiError(error);
}

export async function fetchRoutines(): Promise<Routine[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('routines')
      .select('*, routine_activities(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as RoutineRow[];
  return rows.map(mapRoutine);
}

export async function fetchRoutine(id: string): Promise<Routine | null> {
  const routineId = parseInput(uuidSchema, id, 'Routine id');
  const userId = await requireUserId();
  const row = await fetchRoutineRow(routineId, userId);
  return row ? mapRoutine(row) : null;
}

/**
 * M14 — these multi-step operations are NOT transactional. The Supabase JS
 * client has no multi-statement transactions, so each function below uses
 * compensating cleanup on failure: it restores the previous state
 * best-effort, logs the partial state, and throws instead of returning
 * success with half-applied changes. True atomicity would need a Postgres
 * function called via `rpc` — a follow-up that requires deploying the
 * function to the live database.
 */
export async function createRoutine(input: RoutineInput): Promise<Routine> {
  const values = parseInput(routineInputSchema, input, 'Routine');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('routines')
      .insert({
        user_id: userId,
        name: values.name,
        description: values.description,
        active: values.active,
      })
      .select('*')
      .single(),
  ) as RoutineRow;
  try {
    await insertActivities(row.id, userId, values.activities);
  } catch (error) {
    // Compensating cleanup: without its activities the routine would be an
    // orphan "0 steps" row, so delete it instead of returning success.
    const { error: cleanupError } = await getSupabase()
      .from('routines')
      .delete()
      .eq('id', row.id)
      .eq('user_id', userId);
    if (cleanupError) {
      console.error(
        `[orb-os] createRoutine: activities insert failed for routine ${row.id} and orphan cleanup also failed (${toApiError(cleanupError).message}); routine left without activities`,
      );
    }
    throw error;
  }
  const full = await fetchRoutineRow(row.id, userId);
  return mapRoutine(full ?? { ...row, routine_activities: [] });
}

export async function updateRoutine(id: string, patch: RoutinePatch): Promise<void> {
  const routineId = parseInput(uuidSchema, id, 'Routine id');
  const values = parseInput(routinePatchSchema, patch, 'Routine');
  const userId = await requireUserId();
  const current = await requireRoutineRow(routineId, userId);
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.name !== undefined) update.name = values.name;
  if (values.description !== undefined) update.description = values.description;
  if (values.active !== undefined) update.active = values.active;
  const { error } = await getSupabase()
    .from('routines')
    .update(update)
    .eq('id', routineId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
  if (values.activities !== undefined) {
    // Replace semantics: the supplied list becomes the routine's full set of
    // activities, ordered as given. Omit `activities` to leave them untouched.
    // Snapshot the old activities first (M14): if the new insert fails, the
    // delete below has already removed them, so restore them best-effort
    // instead of leaving the routine with no activities.
    const snapshot: RoutineActivityInput[] = (current.routine_activities ?? [])
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((a) => ({
        title: a.title,
        durationMinutes: a.duration_minutes,
      }));
    const { error: deleteError } = await getSupabase()
      .from('routine_activities')
      .delete()
      .eq('routine_id', routineId)
      .eq('user_id', userId);
    if (deleteError) throw toApiError(deleteError);
    try {
      await insertActivities(routineId, userId, values.activities);
    } catch (insertError) {
      try {
        await insertActivities(routineId, userId, snapshot);
      } catch (restoreError) {
        console.error(
          `[orb-os] updateRoutine: replacement activities insert failed for routine ${routineId} and restoring the ${snapshot.length} previous activities also failed (${toApiError(restoreError).message}); routine left with no activities`,
        );
      }
      throw insertError;
    }
  }
}

export async function deleteRoutine(id: string): Promise<void> {
  const routineId = parseInput(uuidSchema, id, 'Routine id');
  const userId = await requireUserId();
  await requireRoutineRow(routineId, userId);
  const { error } = await getSupabase()
    .from('routines')
    .delete()
    .eq('id', routineId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}

export async function addRoutineActivity(input: {
  routineId: string;
  title: string;
  durationMinutes: number;
}): Promise<void> {
  const values = parseInput(
    routineActivityInputSchema.extend({ routineId: uuidSchema }),
    input,
    'Routine activity',
  );
  const userId = await requireUserId();
  const routine = await requireRoutineRow(values.routineId, userId);
  const siblings = routine.routine_activities ?? [];
  const order = siblings.length > 0 ? Math.max(...siblings.map((a) => a.order)) + 1 : 1;
  const { error } = await getSupabase().from('routine_activities').insert({
    user_id: userId,
    routine_id: values.routineId,
    title: values.title,
    duration_minutes: values.durationMinutes,
    order,
  });
  if (error) throw toApiError(error);
  await touchRoutine(values.routineId, userId);
}

export async function updateRoutineActivity(id: string, patch: Partial<RoutineActivity>): Promise<void> {
  const activityId = parseInput(uuidSchema, id, 'Routine activity id');
  const values = parseInput(routineActivityPatchSchema, patch, 'Routine activity');
  const userId = await requireUserId();
  const current = await fetchRoutineActivityRow(activityId, userId);
  if (!current) throw new NotFoundError('Routine activity', activityId);
  const update: Record<string, unknown> = {};
  if (values.title !== undefined) update.title = values.title;
  if (values.durationMinutes !== undefined) update.duration_minutes = values.durationMinutes;
  if (values.order !== undefined) update.order = values.order;
  if (Object.keys(update).length > 0) {
    const { error } = await getSupabase()
      .from('routine_activities')
      .update(update)
      .eq('id', activityId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
    await touchRoutine(current.routine_id, userId);
  }
}

export async function deleteRoutineActivity(id: string): Promise<void> {
  const activityId = parseInput(uuidSchema, id, 'Routine activity id');
  const userId = await requireUserId();
  const current = await fetchRoutineActivityRow(activityId, userId);
  if (!current) throw new NotFoundError('Routine activity', activityId);
  const { error } = await getSupabase()
    .from('routine_activities')
    .delete()
    .eq('id', activityId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
  await touchRoutine(current.routine_id, userId);
}

export async function reorderRoutineActivities(routineId: string, orderedIds: string[]): Promise<void> {
  const id = parseInput(uuidSchema, routineId, 'Routine id');
  const userId = await requireUserId();
  const routine = await requireRoutineRow(id, userId);
  const currentIds = (routine.routine_activities ?? []).map((a) => a.id);
  const seen = new Set(orderedIds);
  if (orderedIds.length !== currentIds.length || currentIds.some((current) => !seen.has(current))) {
    throw new ValidationError('orderedIds must list every activity of the routine exactly once.');
  }
  // M14: per-row updates are not atomic, so remember the original orders to
  // restore them best-effort if a later row fails mid-reorder.
  const originalOrders = new Map(
    (routine.routine_activities ?? []).map((a) => [a.id, a.order] as const),
  );
  for (let index = 0; index < orderedIds.length; index += 1) {
    const { error } = await getSupabase()
      .from('routine_activities')
      .update({ order: index + 1 })
      .eq('id', orderedIds[index])
      .eq('user_id', userId);
    if (error) {
      const apiError = toApiError(error);
      try {
        // Indexed loop (not for...of over the Map): the tsconfig target
        // predates ES2015 iteration, so Map iteration does not typecheck.
        const restoreList = Array.from(originalOrders.entries());
        for (let i = 0; i < restoreList.length; i += 1) {
          const [activityId, order] = restoreList[i];
          const { error: restoreError } = await getSupabase()
            .from('routine_activities')
            .update({ order })
            .eq('id', activityId)
            .eq('user_id', userId);
          if (restoreError) throw toApiError(restoreError);
        }
      } catch (restoreError) {
        console.error(
          `[orb-os] reorderRoutineActivities: reorder of routine ${id} failed after ${index} of ${orderedIds.length} updates and restoring the original order also failed (${toApiError(restoreError).message}); activities left partially reordered`,
        );
      }
      throw new ApiError(
        'database_error',
        `Could not reorder the routine's activities (${apiError.message}); the previous order was restored.`,
      );
    }
  }
  await touchRoutine(id, userId);
}

export async function logRoutineCompletion(routineId: string): Promise<void> {
  const id = parseInput(uuidSchema, routineId, 'Routine id');
  const userId = await requireUserId();
  const routine = await requireRoutineRow(id, userId);
  await logActivityBestEffort({
    type: 'routine_completed',
    entityType: 'routine',
    entityId: id,
    title: `Completed routine "${routine.name}"`,
    description: null,
  });
}
