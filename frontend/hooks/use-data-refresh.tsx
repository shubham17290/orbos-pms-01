'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * Coarse resource scopes used for targeted invalidation. Mutations bump only
 * the scopes they touch (e.g. checking a habit invalidates `habits`), so
 * unrelated resources (tasks, goals) keep their data and do not refetch.
 */
export const RESOURCE_SCOPES = ['goals', 'tasks', 'habits', 'routines', 'activity'] as const;
export type ResourceScope = (typeof RESOURCE_SCOPES)[number];

/**
 * Maps an async-resource key to its invalidation scope. Keys are the strings
 * passed to `useAsyncResource` (e.g. `goals`, `goal:<id>`, `habit-entries:*`).
 */
export function scopeForResourceKey(key: string): ResourceScope | 'global' {
  if (key === 'goals' || key.startsWith('goal:')) return 'goals';
  if (key === 'tasks') return 'tasks';
  if (key === 'habits' || key.startsWith('habit:') || key.startsWith('habit-entries')) return 'habits';
  if (key === 'routines' || key.startsWith('routine:')) return 'routines';
  if (key === 'activities') return 'activity';
  return 'global';
}

interface DataRefreshValue {
  /** Global version — retained for retry/refresh paths that should reload everything. */
  version: number;
  /** Per-scope versions; a bump refetches only resources mapped to that scope. */
  scopeVersions: Readonly<Record<string, number>>;
  notifyDataChanged: () => void;
  /** Invalidate one or more resource scopes without touching the rest. */
  invalidate: (scopes: ResourceScope | readonly ResourceScope[]) => void;
}

const DataRefreshContext = createContext<DataRefreshValue | null>(null);

export function DataRefreshProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const [scopeVersions, setScopeVersions] = useState<Record<string, number>>({});
  const notifyDataChanged = useCallback(() => setVersion((v) => v + 1), []);
  const invalidate = useCallback((scopes: ResourceScope | readonly ResourceScope[]) => {
    const list = Array.isArray(scopes) ? scopes : [scopes];
    setScopeVersions((prev) => {
      const next = { ...prev };
      for (const scope of list) next[scope] = (next[scope] ?? 0) + 1;
      return next;
    });
  }, []);
  const value = useMemo(
    () => ({ version, scopeVersions, notifyDataChanged, invalidate }),
    [version, scopeVersions, notifyDataChanged, invalidate],
  );
  return <DataRefreshContext.Provider value={value}>{children}</DataRefreshContext.Provider>;
}

export function useDataRefresh(): DataRefreshValue {
  const context = useContext(DataRefreshContext);
  if (!context) {
    throw new Error('useDataRefresh must be used inside DataRefreshProvider');
  }
  return context;
}
