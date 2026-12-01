'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import {
  RESOURCE_SCOPES,
  resourceScopes,
  scopeForResourceKey,
  type ResourceScope,
} from '@/lib/resource-keys';

/**
 * Coarse resource scopes used for targeted invalidation. Mutations bump only
 * the scopes they touch (e.g. checking a habit invalidates `habits`), so
 * unrelated resources (tasks, goals) keep their data and do not refetch.
 *
 * The scopes, key builders and key-to-scope mapping live in
 * `frontend/lib/resource-keys.ts`; they are re-exported here so existing
 * importers keep working.
 */
export { RESOURCE_SCOPES, resourceScopes, scopeForResourceKey };
export type { ResourceScope };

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
