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

export interface FetchActivitiesOptions {
  /** Server-side type filter — exactly equivalent to the old client-side filter. */
  type?: ActivityLog['type'];
  /** Server-side period filter: only rows created at/after this ISO timestamp. */
  since?: string;
  /** Zero-based offset of the first row to return. */
  from?: number;
  /** Maximum rows to return. Omit for the uncapped call (the export backup). */
  limit?: number;
}

/**
 * Activity logs, newest first. `activity_logs` is append-only (~1 row per
 * action), so the Activity page fetches one page at a time (`.range()`)
 * with an optional server-side `.eq('type', …)` instead of loading and
 * rendering every row. The export path (account.service.ts) keeps the
 * uncapped call — the backup must stay complete.
 */
export async function fetchActivities(options?: FetchActivitiesOptions): Promise<ActivityLog[]> {
  const userId = await requireUserId();
  let query = getSupabase()
    .from('activity_logs')
    .select('*')
    .eq('user_id', userId);
  if (options?.type) query = query.eq('type', options.type);
  if (options?.since) query = query.gte('created_at', options.since);
  query = query.order('created_at', { ascending: false });
  if (options?.limit !== undefined) {
    const from = options.from ?? 0;
    query = query.range(from, from + options.limit - 1);
  }
  const rows = unwrap(await query) as ActivityLogRow[];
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
