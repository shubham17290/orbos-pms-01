// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataRefreshProvider, useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';

afterEach(() => cleanup());

/** Two consumers of the same resource key, like DashboardPage's useTasks()
 *  + NotificationsMenu's useTasks(), both mounted on every page. */
function Consumer({ label, load }: { label: string; load: () => Promise<{ title: string }[]> }) {
  const res = useAsyncResource<{ title: string }[]>('tasks', load);
  return <div>{label}:{res.data ? res.data.map((t) => t.title).join(',') : 'loading'}</div>;
}

function RefreshButton() {
  const { notifyDataChanged } = useDataRefresh();
  return <button onClick={() => notifyDataChanged()}>refresh</button>;
}

describe('useAsyncResource in-flight dedupe', () => {
  it('concurrent mounts of the same key share one load call', async () => {
    const mockLoad = vi.fn(async () => [{ title: 'Do lesson 1' }]);
    render(
      <DataRefreshProvider>
        <Consumer label="dashboard" load={mockLoad} />
        <Consumer label="menu" load={mockLoad} />
      </DataRefreshProvider>,
    );
    await waitFor(() => expect(screen.getByText('dashboard:Do lesson 1')).toBeInTheDocument());
    expect(screen.getByText('menu:Do lesson 1')).toBeInTheDocument();
    // Two mounts, one in-flight request — the old code fired two.
    expect(mockLoad).toHaveBeenCalledTimes(1);
  });

  it('a version bump refetches once (not once per consumer), and a later mount refetches again', async () => {
    const mockLoad = vi.fn(async () => [{ title: 'Do lesson 1' }]);
    const { unmount } = render(
      <DataRefreshProvider>
        <Consumer label="dashboard" load={mockLoad} />
        <Consumer label="menu" load={mockLoad} />
        <RefreshButton />
      </DataRefreshProvider>,
    );
    await waitFor(() => expect(screen.getByText('menu:Do lesson 1')).toBeInTheDocument());
    expect(mockLoad).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('refresh'));
    await waitFor(() => expect(mockLoad).toHaveBeenCalledTimes(2));

    // Sequential mount after resolution is NOT deduped — it refetches.
    unmount();
    cleanup();
    render(
      <DataRefreshProvider>
        <Consumer label="later" load={mockLoad} />
      </DataRefreshProvider>,
    );
    await waitFor(() => expect(screen.getByText('later:Do lesson 1')).toBeInTheDocument());
    expect(mockLoad).toHaveBeenCalledTimes(3);
  });
});
