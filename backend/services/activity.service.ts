import { requireUserId } from '../lib/current-user';
import { getSupabase } from '../lib/supabase';
import { activityInputSchema, parseInput } from '../lib/validation';
import type { ActivityLog } from '../types/planner';
import { mapActivityLog, type ActivityLogRow } from './mappers';
import { unwrap } from './result';

export interface ActivityInput {
  type: ActivityLog['type'];
  entityType: ActivityLog['entityType'];
  entityId: string;
  title: string;
  description: string | null;
}

export async function fetchActivities(): Promise<ActivityLog[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as ActivityLogRow[];
  return rows.map(mapActivityLog);
}

export async function addActivityLog(input: ActivityInput): Promise<ActivityLog> {
  const values = parseInput(activityInputSchema, input, 'Activity');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('activity_logs')
      .insert({
        user_id: userId,
        type: values.type,
        entity_type: values.entityType,
        entity_id: values.entityId,
        title: values.title,
        description: values.description,
      })
      .select('*')
      .single(),
  ) as ActivityLogRow;
  return mapActivityLog(row);
}

/**
 * Best-effort logging for service side effects (goal created, task completed,
 * ...). A failed log entry must never fail the operation that triggered it.
 */
export async function logActivityBestEffort(input: ActivityInput): Promise<void> {
  try {
    await addActivityLog(input);
  } catch (error) {
    console.error('Failed to log activity', error);
  }
}
