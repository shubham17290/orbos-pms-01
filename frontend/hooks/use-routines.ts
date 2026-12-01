'use client';

import { useCallback } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { resourceKeys, resourceScopes } from '@/lib/resource-keys';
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

export function useRoutines() {
  return useAsyncResource<Routine[]>(resourceKeys.routines, fetchRoutines);
}

export function useRoutine(id: string) {
  return useAsyncResource<Routine | null>(resourceKeys.routine(id), () => fetchRoutine(id));
}

export function useRoutineActions() {
  const { invalidate } = useDataRefresh();

  const addRoutine = useCallback(
    async (input: Parameters<typeof createRoutine>[0]) => {
      await createRoutine(input);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const editRoutine = useCallback(
    async (id: string, patch: Parameters<typeof updateRoutine>[1]) => {
      await updateRoutine(id, patch);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const removeRoutine = useCallback(
    async (id: string) => {
      await deleteRoutine(id);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const addActivity = useCallback(
    async (routineId: string, input: { title: string; durationMinutes: number }) => {
      await addRoutineActivity({ routineId, ...input });
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const editActivity = useCallback(
    async (id: string, patch: Parameters<typeof updateRoutineActivity>[1]) => {
      await updateRoutineActivity(id, patch);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const removeActivity = useCallback(
    async (id: string) => {
      await deleteRoutineActivity(id);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
  );

  const reorderActivities = useCallback(
    async (routineId: string, orderedIds: string[]) => {
      await reorderRoutineActivities(routineId, orderedIds);
      invalidate(resourceScopes.routines);
    },
    [invalidate],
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