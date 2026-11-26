'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { fetchGoal, fetchGoals } from '@backend/services/goals.service';
import { fetchTasks } from '@backend/services/tasks.service';
import type { Goal, Task } from '@backend/types/planner';

interface AsyncResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useAsyncResource<T>(key: string, load: () => Promise<T>): AsyncResource<T> {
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
    // Keep stale data visible while refreshing (stale-while-revalidate)
    // to avoid full skeleton flicker on every data change.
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

export function useGoals() {
  return useAsyncResource<Goal[]>('goals', fetchGoals);
}

export function useGoal(id: string) {
  return useAsyncResource<Goal | null>(`goal:${id}`, () => fetchGoal(id));
}

export function useTasks() {
  return useAsyncResource<Task[]>('tasks', fetchTasks);
}
