'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';

export interface AsyncResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * Shared async-resource hook: loads `load()` on mount and again whenever
 * the global data version changes (see `useDataRefresh`). `reload()` bumps
 * that global version, so every mounted resource refetches — an explicit
 * accepted trade-off for a personal-scale app (see docs/API.md,
 * "Known limitations — Global data refresh") rather than per-resource
 * invalidation. Previously copy-pasted in use-activity, use-habits,
 * use-planner-data and use-routines (mission audit M18); now the single
 * implementation.
 */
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
