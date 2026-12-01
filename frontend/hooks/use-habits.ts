'use client';

import { useCallback, useEffect, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { resourceKeys, resourceScopes } from '@/lib/resource-keys';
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
  return useAsyncResource<Habit[]>(resourceKeys.habits, fetchHabits);
}

export function useHabit(id: string) {
  return useAsyncResource<Habit | null>(resourceKeys.habit(id), () => fetchHabit(id));
}

export function useHabitEntries(habitId: string) {
  return useAsyncResource<HabitEntry[]>(resourceKeys.habitEntries(habitId), () =>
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
  return useAsyncResource<Record<string, HabitEntry[]>>(
    resourceKeys.habitEntriesBulk(date, ids),
    () => fetchHabitEntriesForHabits(ids, date ? { date } : undefined),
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
      invalidate(resourceScopes.habits);
    },
    [invalidate],
  );

  const editHabit = useCallback(
    async (id: string, patch: Parameters<typeof updateHabit>[1]) => {
      await updateHabit(id, patch);
      invalidate(resourceScopes.habits);
    },
    [invalidate],
  );

  const removeHabit = useCallback(
    async (id: string) => {
      await deleteHabit(id);
      invalidate(resourceScopes.habits);
    },
    [invalidate],
  );

  const checkHabit = useCallback(
    async (habitId: string, date: string, completed: boolean) => {
      await toggleHabitEntry(habitId, date, completed);
      // Habit checks also write an activity log entry.
      invalidate([resourceScopes.habits, resourceScopes.activity]);
    },
    [invalidate],
  );

  return { addHabit, editHabit, removeHabit, checkHabit };
}