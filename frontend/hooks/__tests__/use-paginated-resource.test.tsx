// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataRefreshProvider, resourceScopes, useDataRefresh } from '@/hooks/use-data-refresh';
import { resourceKeys } from '@/lib/resource-keys';
import { usePaginatedResource, type PaginatedLoader } from '@/hooks/use-paginated-resource';

interface Row {
  title: string;
}

interface LoadArgs {
  filter: string;
  from: number;
  limit: number;
}

afterEach(() => cleanup());

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function PagedList({
  filter = 'all',
  load,
  pageSize = 2,
  label = 'list',
}: {
  filter?: string;
  load: (args: LoadArgs) => Promise<Row[]>;
  pageSize?: number;
  label?: string;
}) {
  const resource = usePaginatedResource<Row>(
    resourceKeys.activityFeed(filter),
    ({ from, limit }) => load({ filter, from, limit }),
    pageSize,
  );

  return (
    <section aria-label={label}>
      <div data-testid={`${label}-items`}>{resource.items.map((row) => row.title).join(',')}</div>
      <div data-testid={`${label}-state`}>
        {resource.loading
          ? 'loading'
          : resource.error
            ? `error:${resource.error}`
            : resource.loadingMore
              ? 'loading-more'
              : 'ready'}
      </div>
      <div data-testid={`${label}-has-more`}>{String(resource.hasMore)}</div>
      <button onClick={resource.loadMore}>load more</button>
      <button onClick={resource.reload}>retry</button>
    </section>
  );
}

function InvalidateActivity() {
  const { invalidate } = useDataRefresh();
  return <button onClick={() => invalidate(resourceScopes.activity)}>invalidate activity</button>;
}

function RefreshEverything() {
  const { notifyDataChanged } = useDataRefresh();
  return <button onClick={notifyDataChanged}>refresh everything</button>;
}

function renderList(props: {
  filter?: string;
  load: (args: LoadArgs) => Promise<Row[]>;
  pageSize?: number;
  label?: string;
}) {
  const tree = (
    <DataRefreshProvider>
      <PagedList {...props} />
      <InvalidateActivity />
      <RefreshEverything />
    </DataRefreshProvider>
  );
  return render(tree);
}

const rows = (...titles: string[]): Row[] => titles.map((title) => ({ title }));

describe('usePaginatedResource', () => {
  it('loads the first page, appends the next page, and stops when a short page arrives', async () => {
    const all = rows('a', 'b', 'c');
    const load = vi.fn(async ({ from, limit }: LoadArgs) => all.slice(from, from + limit));

    renderList({ load });
    expect(screen.getByTestId('list-state')).toHaveTextContent('loading');

    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b'));
    expect(load).toHaveBeenNthCalledWith(1, { filter: 'all', from: 0, limit: 2 });
    expect(screen.getByTestId('list-has-more')).toHaveTextContent('true');

    fireEvent.click(screen.getByRole('button', { name: 'load more' }));
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b,c'));
    expect(load).toHaveBeenNthCalledWith(2, { filter: 'all', from: 2, limit: 2 });
    expect(screen.getByTestId('list-has-more')).toHaveTextContent('false');
    expect(screen.getByTestId('list-state')).toHaveTextContent('ready');
  });

  it('handles an empty first page without a load-more action', async () => {
    const load = vi.fn(async () => []);

    renderList({ load });
    await waitFor(() => expect(screen.getByTestId('list-state')).toHaveTextContent('ready'));
    expect(screen.getByTestId('list-items')).toHaveTextContent('');
    expect(screen.getByTestId('list-has-more')).toHaveTextContent('false');
  });

  it('exposes a failed request and reloads from the first page on retry', async () => {
    const load = vi
      .fn<PaginatedLoader<Row>>()
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(rows('recovered'));

    renderList({ load });
    await waitFor(() =>
      expect(screen.getByTestId('list-state')).toHaveTextContent('error:Network down'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'retry' }));
    await waitFor(() =>
      expect(screen.getByTestId('list-items')).toHaveTextContent('recovered'),
    );
    expect(load).toHaveBeenNthCalledWith(2, { filter: 'all', from: 0, limit: 2 });
  });

  it('resets to page 1 when the filter (resource key) changes', async () => {
    const load = vi.fn(async ({ filter, from, limit }: LoadArgs) => {
      const pool = filter === 'all' ? rows('a', 'b', 'c', 'd') : rows('filtered-1', 'filtered-2');
      return pool.slice(from, from + limit);
    });

    const renderPage = (filter: string) => (
      <DataRefreshProvider>
        <PagedList filter={filter} load={load} />
      </DataRefreshProvider>
    );
    const { rerender } = render(renderPage('all'));
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b'));
    fireEvent.click(screen.getByRole('button', { name: 'load more' }));
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b,c,d'));

    rerender(renderPage('task_completed'));
    await waitFor(() =>
      expect(screen.getByTestId('list-items')).toHaveTextContent('filtered-1,filtered-2'),
    );
    expect(load).toHaveBeenLastCalledWith({ filter: 'task_completed', from: 0, limit: 2 });
  });

  it('reloads page 1 when the activity scope is invalidated', async () => {
    const load = vi.fn<PaginatedLoader<Row>>().mockResolvedValueOnce(rows('before'));

    renderList({ load });
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('before'));

    load.mockResolvedValueOnce(rows('after'));
    fireEvent.click(screen.getByRole('button', { name: 'invalidate activity' }));
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('after'));
    expect(load).toHaveBeenNthCalledWith(2, { filter: 'all', from: 0, limit: 2 });
  });

  it('still honours the global notifyDataChanged() refresh', async () => {
    const load = vi.fn<PaginatedLoader<Row>>().mockResolvedValueOnce(rows('before'));

    renderList({ load });
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('before'));

    load.mockResolvedValueOnce(rows('after-global'));
    fireEvent.click(screen.getByRole('button', { name: 'refresh everything' }));
    await waitFor(() =>
      expect(screen.getByTestId('list-items')).toHaveTextContent('after-global'),
    );
    expect(load).toHaveBeenNthCalledWith(2, { filter: 'all', from: 0, limit: 2 });
  });

  it('ignores a second load-more click while the next page is in flight', async () => {
    const pageTwo = deferred<Row[]>();
    const load = vi.fn<PaginatedLoader<Row>>(({ from }) => {
      if (from === 0) return Promise.resolve(rows('a', 'b'));
      return pageTwo.promise;
    });

    renderList({ load });
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b'));

    const more = screen.getByRole('button', { name: 'load more' });
    fireEvent.click(more);
    fireEvent.click(more);

    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith({ filter: 'all', from: 2, limit: 2 });

    await act(async () => {
      pageTwo.resolve(rows('c', 'd'));
      await pageTwo.promise;
    });
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b,c,d'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('does not let an out-of-order page overwrite a newer first page', async () => {
    const pending: { from: number; request: ReturnType<typeof deferred<Row[]>> }[] = [];
    const load = vi.fn<PaginatedLoader<Row>>(({ from }) => {
      const request = deferred<Row[]>();
      pending.push({ from, request });
      return request.promise;
    });

    renderList({ load });
    expect(pending).toHaveLength(1);
    await act(async () => {
      pending[0].request.resolve(rows('a', 'b'));
      await pending[0].request.promise;
    });
    await waitFor(() => expect(screen.getByTestId('list-items')).toHaveTextContent('a,b'));

    fireEvent.click(screen.getByRole('button', { name: 'load more' }));
    expect(pending).toHaveLength(2);
    expect(pending[1].from).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'invalidate activity' }));
    expect(pending).toHaveLength(3);
    expect(pending[2].from).toBe(0);

    await act(async () => {
      pending[2].request.resolve(rows('fresh-1', 'fresh-2'));
      await pending[2].request.promise;
    });
    await waitFor(() =>
      expect(screen.getByTestId('list-items')).toHaveTextContent('fresh-1,fresh-2'),
    );

    await act(async () => {
      pending[1].request.resolve(rows('stale-3', 'stale-4'));
      await pending[1].request.promise;
    });
    expect(screen.getByTestId('list-items')).toHaveTextContent('fresh-1,fresh-2');
    expect(screen.getByTestId('list-items')).not.toHaveTextContent('stale');
    expect(screen.getByTestId('list-state')).toHaveTextContent('ready');
  });

  it('shares one in-flight first page between two mounts of the same resource', async () => {
    const load = vi.fn<PaginatedLoader<Row>>(async () => rows('shared'));

    render(
      <DataRefreshProvider>
        <PagedList load={load} label="first" />
        <PagedList load={load} label="second" />
      </DataRefreshProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('first-items')).toHaveTextContent('shared');
      expect(screen.getByTestId('second-items')).toHaveTextContent('shared');
    });
    expect(load).toHaveBeenCalledTimes(1);
  });
});
