import { requireUserId } from '../lib/current-user';
import { NotFoundError, ValidationError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  habitEntrySchema,
  habitInputSchema,
  habitPatchSchema,
  parseInput,
  uuidSchema,
} from '../lib/validation';
import type { Habit, HabitEntry, HabitFrequency } from '../types/planner';
import { logActivityBestEffort } from './activity.service';
import { mapHabit, mapHabitEntry, type HabitEntryRow, type HabitRow } from './mappers';
import { toApiError, unwrap } from './result';
import { calculateStreak } from './streaks';

export interface HabitInput {
  name: string;
  description: string;
  category: string;
  frequency: HabitFrequency;
  targetDays: number[];
  startDate: string;
  reminderPreference: boolean;
}

async function fetchHabitRow(id: string, userId: string): Promise<HabitRow | null> {
  const { data, error } = await getSupabase()
    .from('habits')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return (data as HabitRow | null) ?? null;
}

async function requireHabitRow(id: string, userId: string): Promise<HabitRow> {
  const row = await fetchHabitRow(id, userId);
  if (!row) throw new NotFoundError('Habit', id);
  return row;
}

function uniqueSortedDays(days: number[]): number[] {
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

export async function fetchHabits(): Promise<Habit[]> {
  const userId = await requireUserId();
  const rows = unwrap(
    await getSupabase()
      .from('habits')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ) as HabitRow[];
  return rows.map(mapHabit);
}

export async function fetchHabit(id: string): Promise<Habit | null> {
  const habitId = parseInput(uuidSchema, id, 'Habit id');
  const userId = await requireUserId();
  const row = await fetchHabitRow(habitId, userId);
  return row ? mapHabit(row) : null;
}

export async function createHabit(input: HabitInput): Promise<Habit> {
  const values = parseInput(habitInputSchema, input, 'Habit');
  const userId = await requireUserId();
  const row = unwrap(
    await getSupabase()
      .from('habits')
      .insert({
        user_id: userId,
        name: values.name,
        description: values.description,
        category: values.category,
        frequency: values.frequency,
        target_days: uniqueSortedDays(values.targetDays),
        start_date: values.startDate,
        reminder_preference: values.reminderPreference,
        active: true,
      })
      .select('*')
      .single(),
  ) as HabitRow;
  return mapHabit(row);
}

export async function updateHabit(
  id: string,
  patch: Partial<HabitInput> & { active?: boolean },
): Promise<void> {
  const habitId = parseInput(uuidSchema, id, 'Habit id');
  const values = parseInput(habitPatchSchema, patch, 'Habit');
  const userId = await requireUserId();
  const current = await requireHabitRow(habitId, userId);
  // M4: the patch schema can only check the fields the patch itself sets, so
  // check the effective state here — clearing targetDays on an already
  // weekly/custom habit (or switching it to weekly/custom with no days)
  // must be rejected: such a habit could never be checked off.
  const effectiveFrequency = values.frequency ?? current.frequency;
  const effectiveDays =
    values.targetDays !== undefined ? uniqueSortedDays(values.targetDays) : current.target_days;
  if ((effectiveFrequency === 'weekly' || effectiveFrequency === 'custom') && effectiveDays.length === 0) {
    throw new ValidationError('Choose at least one target day for a weekly or custom habit.', [
      'targetDays: Choose at least one target day for a weekly or custom habit',
    ]);
  }
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.name !== undefined) update.name = values.name;
  if (values.description !== undefined) update.description = values.description;
  if (values.category !== undefined) update.category = values.category;
  if (values.frequency !== undefined) update.frequency = values.frequency;
  if (values.targetDays !== undefined) update.target_days = uniqueSortedDays(values.targetDays);
  if (values.startDate !== undefined) update.start_date = values.startDate;
  if (values.reminderPreference !== undefined) update.reminder_preference = values.reminderPreference;
  if (values.active !== undefined) update.active = values.active;
  if (Object.keys(update).length > 1) {
    const { error } = await getSupabase()
      .from('habits')
      .update(update)
      .eq('id', habitId)
      .eq('user_id', userId);
    if (error) throw toApiError(error);
  }
}

export async function deleteHabit(id: string): Promise<void> {
  const habitId = parseInput(uuidSchema, id, 'Habit id');
  const userId = await requireUserId();
  await requireHabitRow(habitId, userId);
  const { error } = await getSupabase()
    .from('habits')
    .delete()
    .eq('id', habitId)
    .eq('user_id', userId);
  if (error) throw toApiError(error);
}

export async function fetchHabitEntries(habitId: string): Promise<HabitEntry[]> {
  const id = parseInput(uuidSchema, habitId, 'Habit id');
  const userId = await requireUserId();
  await requireHabitRow(id, userId);
  const rows = unwrap(
    await getSupabase()
      .from('habit_entries')
      .select('*')
      .eq('habit_id', id)
      .eq('user_id', userId)
      .order('date', { ascending: true }),
  ) as HabitEntryRow[];
  return rows.map(mapHabitEntry);
}

/**
 * Batched entries fetch: one `habit_entries` query for many habits instead
 * of one query per habit (the Habits page, Dashboard and export used to run
 * 1+N queries per load). Rows are grouped client-side by `habit_id` into
 * the same `entriesByHabit` shape the per-habit call produced, with an
 * empty array for every requested habit that has no rows, so callers can
 * keep using `grouped[id] ?? []` unchanged. `options.date` narrows the
 * single query to one day (Dashboard "today" view). Unlike
 * `fetchHabitEntries` this does NOT throw NotFoundError for an unknown id:
 * call sites pass ids that came from a just-run `fetchHabits`, so the
 * existence check is redundant there. With no ids it returns without
 * querying at all — supabase-js `.in()` with an empty array produces an
 * invalid filter.
 */
export async function fetchHabitEntriesForHabits(
  ids: string[],
  options?: { date?: string },
): Promise<Record<string, HabitEntry[]>> {
  const grouped: Record<string, HabitEntry[]> = {};
  for (const id of ids) grouped[id] = [];
  if (ids.length === 0) return grouped;
  const userId = await requireUserId();
  let query = getSupabase()
    .from('habit_entries')
    .select('*')
    .eq('user_id', userId)
    .in('habit_id', ids);
  if (options?.date) query = query.eq('date', options.date);
  const rows = unwrap(await query.order('date', { ascending: true })) as HabitEntryRow[];
  for (const entry of rows.map(mapHabitEntry)) {
    (grouped[entry.habitId] ??= []).push(entry);
  }
  return grouped;
}

export async function toggleHabitEntry(
  habitId: string,
  date: string,
  completed: boolean,
): Promise<HabitEntry> {
  const values = parseInput(habitEntrySchema, { habitId, date, completed }, 'Habit entry');
  const userId = await requireUserId();
  const habit = await requireHabitRow(values.habitId, userId);
  // L2: only log `habit_completed` on the incomplete -> complete transition.
  // Re-toggling an already-completed entry used to log a duplicate every time.
  const previous = await getHabitEntry(values.habitId, values.date);
  const row = unwrap(
    await getSupabase()
      .from('habit_entries')
      .upsert(
        {
          user_id: userId,
          habit_id: values.habitId,
          date: values.date,
          completed: values.completed,
        },
        { onConflict: 'habit_id,date' },
      )
      .select('*')
      .single(),
  ) as HabitEntryRow;
  if (values.completed && !previous?.completed) {
    await logActivityBestEffort({
      type: 'habit_completed',
      entityType: 'habit',
      entityId: values.habitId,
      title: `Completed habit "${habit.name}" for ${values.date}`,
      description: 'Habit checked off',
    });
  }
  return mapHabitEntry(row);
}

export async function getHabitEntry(habitId: string, date: string): Promise<HabitEntry | null> {
  const values = parseInput(habitEntrySchema, { habitId, date, completed: false }, 'Habit entry');
  const userId = await requireUserId();
  const { data, error } = await getSupabase()
    .from('habit_entries')
    .select('*')
    .eq('habit_id', values.habitId)
    .eq('date', values.date)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return data ? mapHabitEntry(data as HabitEntryRow) : null;
}

/**
 * Frequency-aware streaks (see ./streaks.ts). Kept async to preserve the
 * existing call signature; `today` is an optional override for tests.
 */
export async function computeStreak(
  habit: Habit,
  entries: HabitEntry[],
  today?: string,
): Promise<{ current: number; longest: number }> {
  return calculateStreak(habit, entries, today);
}
