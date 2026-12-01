'use client';

import { useCallback } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';
import { resourceKeys, resourceScopes } from '@/lib/resource-keys';
import { fetchActivities, addActivityLog } from '@backend/services/activity.service';
import type { ActivityLog } from '@backend/types/planner';

export function useActivities() {
  return useAsyncResource<ActivityLog[]>(resourceKeys.activities, fetchActivities);
}

export function useActivityActions() {
  const { invalidate } = useDataRefresh();

  const logActivity = useCallback(
    async (input: Parameters<typeof addActivityLog>[0]) => {
      await addActivityLog(input);
      invalidate(resourceScopes.activity);
    },
    [invalidate],
  );

  return { logActivity };
}