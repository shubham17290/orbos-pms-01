'use client';

import { useCallback } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { fetchActivities, addActivityLog } from '@backend/services/activity.service';
import type { ActivityLog } from '@backend/types/planner';

export function useActivities() {
  return useAsyncResource<ActivityLog[]>('activities', fetchActivities);
}

export function useActivityActions() {
  const { invalidate } = useDataRefresh();

  const logActivity = useCallback(
    async (input: Parameters<typeof addActivityLog>[0]) => {
      await addActivityLog(input);
      invalidate('activity');
    },
    [invalidate],
  );

  return { logActivity };
}