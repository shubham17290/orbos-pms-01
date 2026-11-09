'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { fetchActivities, addActivityLog } from '@backend/services/activity.service';
import type { ActivityLog } from '@backend/types/planner';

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

export function useActivities() {
  return useAsyncResource<ActivityLog[]>('activities', fetchActivities);
}

export function useActivityActions() {
  const { notifyDataChanged } = useDataRefresh();

  const logActivity = useCallback(
    async (input: Parameters<typeof addActivityLog>[0]) => {
      try {
        await addActivityLog(input);
        notifyDataChanged();
      } catch (err) {
        throw err;
      }
    },
    [notifyDataChanged],
  );

  return { logActivity };
}