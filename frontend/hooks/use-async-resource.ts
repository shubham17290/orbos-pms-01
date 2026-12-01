'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { scopeForResourceKey, type ResourceKey } from '@/lib/resource-keys';

export interface AsyncResource<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/**
 * In-flight loads, keyed by resource key. Concurrent mounts of the same
 * resource (e.g. DashboardPage's useTasks() + NotificationsMenu's
 * useTasks(), both mounted on every page) share one promise instead of
 * firing one identical PostgREST request each. Only the in-flight promise
 * is shared — the entry is removed as soon as it settles, so a later
 * mount (or the next global-version bump) refetches normally and the
 * documented global-version fan-out semantics are untouched. This is
 * deliberately not a data cache: no stale-while-revalidate behaviour
 * changes. Same pattern as the in-flight getUser/profile promises in
 * backend/services/auth.service.ts (PR #10).
 */
const inflightLoads = new Map<string, Promise<unknown>>();

/**
 * Drops in-flight load promises. Called on sign-out so a subsequent session
 * can never mount onto a request started for the previous user; each pending
 * promise's own cleanup is a no-op once the entry is gone.
 */
export function clearInflightLoads(): void {
  inflightLoads.clear();
}

/**
 * Shared async-resource hook: loads `load()` on mount and again whenever
 * its resource scope is invalidated (see `invalidate` in `useDataRefresh`).
 * Mutations bump only the scopes they touch, so checking a habit no longer
 * refetches goals or tasks. `reload()` still bumps the global version for
 * explicit "Retry" actions, which intentionally reloads everything.
 * Previously copy-pasted in use-activity, use-habits, use-planner-data and
 * use-routines (mission audit M18); now the single implementation.
 */
export function useAsyncResource<T>(key: ResourceKey | string, load: () => Promise<T>): AsyncResource<T> {
  const { version, scopeVersions, notifyDataChanged } = useDataRefresh();
  const scope = scopeForResourceKey(key);
  // The per-scope counter is the targeted part: a mutation that invalidates
  // only its own scope refetches only the resources mapped to it. The global
  // `version` stays for explicit "refresh everything" paths (retry buttons).
  // Unknown keys are mapped to 'global' by scopeForResourceKey, which keeps
  // them on the (conservative) global-only path rather than a wrong scope.
  const scopeVersion = scope === 'global' ? 0 : (scopeVersions?.[scope] ?? 0);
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
    const shared = inflightLoads.get(key) as Promise<T> | undefined;
    const pending =
      shared ??
      (() => {
        const promise = loadRef.current();
        inflightLoads.set(key, promise);
        const clear = () => {
          if (inflightLoads.get(key) === promise) inflightLoads.delete(key);
        };
        promise.then(clear, clear);
        return promise;
      })();
    pending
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
  }, [key, version, scopeVersion]);

  const reload = useCallback(() => notifyDataChanged(), [notifyDataChanged]);

  return { ...state, reload };
}
