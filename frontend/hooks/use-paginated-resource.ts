'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDataRefresh } from '@/hooks/use-data-refresh';
import { scopeForResourceKey, type ResourceKey } from '@/lib/resource-keys';

export interface PaginatedResource<T> {
  items: T[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
  loadMore: () => void;
  /** Reloads this resource only (from page 1). */
  reload: () => void;
}

export interface PaginatedLoadOptions {
  from: number;
  limit: number;
}

export type PaginatedLoader<T> = (options: PaginatedLoadOptions) => Promise<T[]>;

interface PaginatedState<T> {
  items: T[];
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  hasMore: boolean;
}

/**
 * In-flight page requests, keyed by resource key + offset + limit. Concurrent
 * mounts of the same page share one request (for example two components
 * loading the activity feed), exactly like `useAsyncResource` does for
 * whole-resource requests. Entries are removed as soon as they settle, so
 * this is request deduplication, not a data cache.
 */
const inflightPages = new Map<string, Promise<unknown>>();

/** Drops in-flight page promises on sign-out (same reason as clearInflightLoads). */
export function clearInflightPageLoads(): void {
  inflightPages.clear();
}

function loadPageShared<T>(
  key: string,
  from: number,
  limit: number,
  load: () => Promise<T[]>,
): Promise<T[]> {
  const requestKey = `${key}|${from}|${limit}`;
  const existing = inflightPages.get(requestKey) as Promise<T[]> | undefined;
  if (existing) return existing;

  const promise = load();
  inflightPages.set(requestKey, promise);
  const clear = () => {
    if (inflightPages.get(requestKey) === promise) inflightPages.delete(requestKey);
  };
  promise.then(clear, clear);
  return promise;
}

/**
 * Paginated sibling of `useAsyncResource`.
 *
 * It preserves the shared data-refresh contract (global version, per-scope
 * invalidation) while owning cursor state, append semantics, duplicate-click
 * suppression and stale-response rejection. A key change (for example the
 * Activity filter) resets to page 1; invalidation of the resource's scope
 * does the same. Loaded pages are never cached after they settle.
 */
export function usePaginatedResource<T>(
  key: ResourceKey,
  load: PaginatedLoader<T>,
  pageSize: number,
): PaginatedResource<T> {
  const { version, scopeVersions } = useDataRefresh();
  const scope = scopeForResourceKey(key);
  const scopeVersion = scopeVersions?.[scope] ?? 0;
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<PaginatedState<T>>({
    items: [],
    loading: true,
    loadingMore: false,
    error: null,
    hasMore: false,
  });

  const loadRef = useRef(load);
  const pageSizeRef = useRef(pageSize);
  const itemsRef = useRef<T[]>([]);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  /**
   * Monotonic generation. Every first-page load (mount, key change,
   * invalidation, retry) and every unmount increments it, so a page request
   * that resolves after a reset is discarded instead of overwriting newer
   * data. This is what makes out-of-order responses safe.
   */
  const generationRef = useRef(0);

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    pageSizeRef.current = Math.max(1, pageSize);
  }, [pageSize]);

  useEffect(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    const limit = pageSizeRef.current;
    let cancelled = false;

    loadingMoreRef.current = false;
    itemsRef.current = [];
    hasMoreRef.current = false;
    setState({ items: [], loading: true, loadingMore: false, error: null, hasMore: false });

    const pending = loadPageShared(key, 0, limit, () =>
      loadRef.current({ from: 0, limit }),
    );

    pending
      .then((items) => {
        if (cancelled || generation !== generationRef.current) return;
        const hasMore = items.length === limit;
        itemsRef.current = items;
        hasMoreRef.current = hasMore;
        setState({ items, loading: false, loadingMore: false, error: null, hasMore });
      })
      .catch((error: unknown) => {
        if (cancelled || generation !== generationRef.current) return;
        itemsRef.current = [];
        hasMoreRef.current = false;
        setState({
          items: [],
          loading: false,
          loadingMore: false,
          error: error instanceof Error ? error.message : 'Something went wrong while loading.',
          hasMore: false,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [key, version, scopeVersion, pageSize, reloadToken]);

  const loadMore = useCallback(() => {
    if (loadingMoreRef.current || !hasMoreRef.current) return;

    const generation = generationRef.current;
    const limit = pageSizeRef.current;
    const from = itemsRef.current.length;
    loadingMoreRef.current = true;
    setState((prev) => ({ ...prev, loadingMore: true, error: null }));

    const pending = loadPageShared(key, from, limit, () => loadRef.current({ from, limit }));

    pending
      .then((items) => {
        if (generation !== generationRef.current) return;
        const next = [...itemsRef.current, ...items];
        const hasMore = items.length === limit;
        itemsRef.current = next;
        hasMoreRef.current = hasMore;
        loadingMoreRef.current = false;
        setState({ items: next, loading: false, loadingMore: false, error: null, hasMore });
      })
      .catch((error: unknown) => {
        if (generation !== generationRef.current) return;
        loadingMoreRef.current = false;
        setState((prev) => ({
          ...prev,
          loadingMore: false,
          error:
            error instanceof Error ? error.message : 'Something went wrong while loading.',
        }));
      });
  }, [key]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  return { ...state, loadMore, reload };
}
