'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import {
  fetchHabits,
  fetchHabit,
  createHabit,
  updateHabit,
  deleteHabit,
  fetchHabitEntries,
  toggleHabitEntry,
  computeStreak,
} from '@backend/services/habits.service';
import type { Habit, HabitEntry } from '@backend/types/planner';

interface AsyncResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

function useAsyncResource<T>(key: string, load: () => Promise<T>): AsyncResource<T> {
  const { version, notifyDataChanged } = useDataRefresh();
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({
    data: null,
    loading: true,
    error: null,
  });
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    let active = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    loadRef.current()
      .then((data) => {
        if (active) setState({ data, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setState((prev) => ({
            data: prev.data,
            loading: false,
            error: err instanceof Error ? err.message : 'Something went wrong while loading.',
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [key, version]);

  const reload = useCallback(() => notifyDataChanged(), [notifyDataChanged]);

  return { ...state, reload };
}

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

export function useHabitStreak(habit: Habit | null, entries: HabitEntry[]) {
  const [streak, setStreak] = useState({ current: 0, longest: 0 });

  useEffect(() => {
    if (!habit) return;
    computeStreak(habit, entries).then(setStreak);
  }, [habit, entries]);

  return streak;
}

export function useHabitActions() {
  const { notifyDataChanged } = useDataRefresh();

  const addHabit = useCallback(
    async (input: Parameters<typeof createHabit>[0]) => {
      try {
        await createHabit(input);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const editHabit = useCallback(
    async (id: string, patch: Parameters<typeof updateHabit>[1]) => {
      try {
        await updateHabit(id, patch);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const removeHabit = useCallback(
    async (id: string) => {
      try {
        await deleteHabit(id);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const checkHabit = useCallback(
    async (habitId: string, date: string, completed: boolean) => {
      try {
        await toggleHabitEntry(habitId, date, completed);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  return { addHabit, editHabit, removeHabit, checkHabit };
}