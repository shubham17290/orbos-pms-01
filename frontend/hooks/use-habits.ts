'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';
import {
  fetchHabits,
  fetchHabit,
  createHabit,
  updateHabit,
  deleteHabit,
  fetchHabitEntries,
  fetchHabitEntriesForHabits,
  toggleHabitEntry,
  computeStreak,
} from '@backend/services/habits.service';
import type { Habit, HabitEntry } from '@backend/types/planner';

export function useHabits() {
  return useAsyncResource<Habit[]>('habits', fetchHabits);
}

export function useHabit(id: string) {
  return useAsyncResource<Habit | null>(`habit:${id}`, () => fetchHabit(id));
}

export function useHabitEntries(habitId: string) {
  return useAsyncResource<HabitEntry[]>(`habit-entries:${habitId}`, () =>
    fetchHabitEntries(habitId),
  );
}

/**
 * Batched entries for several habits (one query instead of N). Pass `date` to
 * load a single day, e.g. the Dashboard's "today" view. The key includes the
 * sorted ids so adding/removing a habit naturally refetches; the key is also
 * mapped to the `habits` scope, so checking a habit refreshes it.
 */
export function useHabitEntriesForHabits(ids: string[], date?: string) {
  const key = `habit-entries-bulk:${date ?? 'all'}:${[...ids].sort().join(',')}`;
  return useAsyncResource<Record<string, HabitEntry[]>>(key, () =>
    fetchHabitEntriesForHabits(ids, date ? { date } : undefined),
  );
}

export function useHabitStreak(habit: Habit | null, entries: HabitEntry[]) {
  const [streak, setStreak] = useState({ current: 0, longest: 0 });

  useEffect(() => {
    if (!habit) return;
    computeStreak(habit, entries).then(setStreak);
  }, [habit, entries]);

  return streak;
}

export function useHabitActions() {
  const { invalidate } = useDataRefresh();

  const addHabit = useCallback(
    async (input: Parameters<typeof createHabit>[0]) => {
      await createHabit(input);
      invalidate('habits');
    },
    [invalidate],
  );

  const editHabit = useCallback(
    async (id: string, patch: Parameters<typeof updateHabit>[1]) => {
      await updateHabit(id, patch);
      invalidate('habits');
    },
    [invalidate],
  );

  const removeHabit = useCallback(
    async (id: string) => {
      await deleteHabit(id);
      invalidate('habits');
    },
    [invalidate],
  );

  const checkHabit = useCallback(
    async (habitId: string, date: string, completed: boolean) => {
      await toggleHabitEntry(habitId, date, completed);
      // Habit checks also write an activity log entry.
      invalidate(['habits', 'activity']);
    },
    [invalidate],
  );

  return { addHabit, editHabit, removeHabit, checkHabit };
}