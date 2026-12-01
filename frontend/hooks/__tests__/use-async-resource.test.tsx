// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DataRefreshProvider, scopeForResourceKey, useDataRefresh } from '@/hooks/use-data-refresh';
import { useAsyncResource } from '@/hooks/use-async-resource';

afterEach(() => cleanup());

/** Two consumers of the same resource key, like DashboardPage's useTasks()
 *  + NotificationsMenu's useTasks(), both mounted on every page. */
function Consumer({ label, load, resourceKey = 'tasks' }: { label: string; load: () => Promise<{ title: string }[]>; resourceKey?: string }) {
  const res = useAsyncResource<{ title: string }[]>(resourceKey, load);
  return <div>{label}:{res.data ? res.data.map((t) => t.title).join(',') : 'loading'}</div>;
}

function RefreshButton() {
  const { notifyDataChanged } = useDataRefresh();
  return <button onClick={() => notifyDataChanged()}>refresh</button>;
}

function InvalidateButton({ scope }: { scope: 'tasks' | 'goals' }) {
  const { invalidate } = useDataRefresh();
  return <button onClick={() => invalidate(scope)}>invalidate {scope}</button>;
}

describe('scopeForResourceKey', () => {
  it('maps every known resource key to its invalidation scope', () => {
    expect(scopeForResourceKey('goals')).toBe('goals');
    expect(scopeForResourceKey('goal:goal-1')).toBe('goals');
    expect(scopeForResourceKey('tasks')).toBe('tasks');
    expect(scopeForResourceKey('habits')).toBe('habits');
    expect(scopeForResourceKey('habit:habit-1')).toBe('habits');
    expect(scopeForResourceKey('habit-entries:habit-1')).toBe('habits');
    expect(scopeForResourceKey('habit-entries-bulk:2026-12-01:habit-1,habit-2')).toBe('habits');
    expect(scopeForResourceKey('routines')).toBe('routines');
    expect(scopeForResourceKey('routine:routine-1')).toBe('routines');
    expect(scopeForResourceKey('activities')).toBe('activity');
  });

  it('falls back to the global scope for unknown keys', () => {
    expect(scopeForResourceKey('notifications')).toBe('global');
  });
});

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

  it('invalidate refetches only resources in that scope', async () => {
    const mockTasks = vi.fn(async () => [{ title: 'Task 1' }]);
    const mockGoals = vi.fn(async () => [{ title: 'Goal 1' }]);
    render(
      <DataRefreshProvider>
        <Consumer label="tasks" load={mockTasks} />
        <Consumer label="goals" load={mockGoals} resourceKey="goals" />
        <InvalidateButton scope="tasks" />
      </DataRefreshProvider>,
    );
    await waitFor(() => expect(screen.getByText('tasks:Task 1')).toBeInTheDocument());
    expect(screen.getByText('goals:Goal 1')).toBeInTheDocument();
    expect(mockTasks).toHaveBeenCalledTimes(1);
    expect(mockGoals).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('invalidate tasks'));

    await waitFor(() => expect(mockTasks).toHaveBeenCalledTimes(2));
    // Goals are untouched by a tasks invalidation.
    expect(mockGoals).toHaveBeenCalledTimes(1);
  });
});
