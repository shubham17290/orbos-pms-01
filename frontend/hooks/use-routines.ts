'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import {
  fetchRoutines,
  fetchRoutine,
  createRoutine,
  updateRoutine,
  deleteRoutine,
  addRoutineActivity,
  updateRoutineActivity,
  deleteRoutineActivity,
  reorderRoutineActivities,
} from '@backend/services/routines.service';
import type { Routine, RoutineActivity } from '@backend/types/planner';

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

export function useRoutines() {
  return useAsyncResource<Routine[]>('routines', fetchRoutines);
}

export function useRoutine(id: string) {
  return useAsyncResource<Routine | null>(`routine:${id}`, () => fetchRoutine(id));
}

export function useRoutineActions() {
  const { notifyDataChanged } = useDataRefresh();

  const addRoutine = useCallback(
    async (input: Parameters<typeof createRoutine>[0]) => {
      try {
        await createRoutine(input);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const editRoutine = useCallback(
    async (id: string, patch: Parameters<typeof updateRoutine>[1]) => {
      try {
        await updateRoutine(id, patch);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const removeRoutine = useCallback(
    async (id: string) => {
      try {
        await deleteRoutine(id);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const addActivity = useCallback(
    async (routineId: string, input: { title: string; durationMinutes: number }) => {
      try {
        await addRoutineActivity({ routineId, ...input });
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const editActivity = useCallback(
    async (id: string, patch: Parameters<typeof updateRoutineActivity>[1]) => {
      try {
        await updateRoutineActivity(id, patch);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const removeActivity = useCallback(
    async (id: string) => {
      try {
        await deleteRoutineActivity(id);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  const reorderActivities = useCallback(
    async (routineId: string, orderedIds: string[]) => {
      try {
        await reorderRoutineActivities(routineId, orderedIds);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  return {
    addRoutine,
    editRoutine,
    removeRoutine,
    addActivity,
    editActivity,
    removeActivity,
    reorderActivities,
  };
}