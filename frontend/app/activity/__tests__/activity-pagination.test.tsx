// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActivityLog } from '@backend/types/planner';
import {
  DataRefreshProvider,
  resourceScopes,
  useDataRefresh,
} from '@/hooks/use-data-refresh';

// jsdom lacks pointer-capture APIs; Radix Select calls hasPointerCapture
// on pointerdown, which throws without these stubs.
if (typeof Element.prototype.hasPointerCapture !== 'function') {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
}
if (typeof Element.prototype.scrollIntoView !== 'function') {
  Element.prototype.scrollIntoView = () => {};
}

const mockFetchActivities = vi.fn();

vi.mock('@backend/services/activity.service', () => ({
  fetchActivities: (...args: unknown[]) => mockFetchActivities(...args),
}));

import ActivityPage from '../page';

afterEach(() => cleanup());

/** 250 logs, newest first; even rows are task_completed, odd are goal_created. */
function fixtureLogs(): ActivityLog[] {
  return Array.from({ length: 250 }, (_, i) => ({
    id: `77777777-7777-4777-8777-${String(i).padStart(12, '0')}`,
    type: (i % 2 === 0 ? 'task_completed' : 'goal_created') as ActivityLog['type'],
    entityType: 'task' as const,
    entityId: '33333333-3333-4333-8333-333333333333',
    title: `Log ${250 - i}`,
    description: null,
    createdAt: '2026-11-22T10:00:00.000Z',
  }));
}

const ALL_LOGS = fixtureLogs();

function paginate(options?: { type?: string; from?: number; limit?: number }) {
  const pool = options?.type ? ALL_LOGS.filter((l) => l.type === options.type) : ALL_LOGS;
  const from = options?.from ?? 0;
  const limit = options?.limit ?? pool.length;
  return pool.slice(from, from + limit);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function ActivityInvalidator() {
  const { invalidate } = useDataRefresh();
  return (
    <button onClick={() => invalidate(resourceScopes.activity)}>invalidate activity</button>
  );
}

function renderPage() {
  return render(
    <DataRefreshProvider>
      <ActivityPage />
      <ActivityInvalidator />
    </DataRefreshProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchActivities.mockImplementation(async (options?: { type?: string; from?: number; limit?: number }) =>
    paginate(options),
  );
});

function rowTitles(): string[] {
  return screen.getAllByText(/^Log \d+$/).map((el) => el.textContent ?? '');
}

describe('ActivityPage pagination', () => {
  it('announces loading, then loads the first page and appends the next page', async () => {
    const user = userEvent.setup();
    renderPage();

    // The initial load is a real status region with decorative skeleton hidden
    // from assistive technology.
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading…');
    expect(status.querySelector('[aria-hidden="true"]')).not.toBeNull();

    await waitFor(() => expect(rowTitles()).toHaveLength(100));
    expect(screen.getByRole('heading', { level: 2, name: 'Activity' })).toBeInTheDocument();
    expect(mockFetchActivities).toHaveBeenCalledTimes(1);
    expect(mockFetchActivities).toHaveBeenCalledWith({ type: undefined, from: 0, limit: 100 });
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(rowTitles()).toHaveLength(200));
    expect(mockFetchActivities).toHaveBeenCalledTimes(2);
    expect(mockFetchActivities).toHaveBeenLastCalledWith({ type: undefined, from: 100, limit: 100 });
    // Page 1 rows are still there; page 2 rows were appended, not replaced.
    expect(rowTitles()[0]).toBe('Log 250');
    expect(rowTitles()[199]).toBe('Log 51');
  });

  it('changing the filter resets to page 1 with a server-side type filter', async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(rowTitles()).toHaveLength(100));

    // Load a second page first, so a missing reset would show 200 rows.
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(rowTitles()).toHaveLength(200));

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Task completed' }));
    await waitFor(() => expect(rowTitles()).toHaveLength(100));
    expect(mockFetchActivities).toHaveBeenLastCalledWith({ type: 'task_completed', from: 0, limit: 100 });
    expect(rowTitles()[0]).toBe('Log 250');
    expect(rowTitles()[99]).toBe('Log 52');
  });

  it('shows the empty state and no load-more action when there are no entries', async () => {
    mockFetchActivities.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText('No activity yet')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('shows an alert with the failure reason and retries from page 1', async () => {
    const user = userEvent.setup();
    mockFetchActivities.mockRejectedValueOnce(new Error('Network down'));
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unable to load activity.');
    expect(alert).toHaveTextContent('Network down');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(rowTitles()).toHaveLength(100));
    expect(mockFetchActivities).toHaveBeenCalledTimes(2);
    expect(mockFetchActivities).toHaveBeenLastCalledWith({ type: undefined, from: 0, limit: 100 });
  });

  it('reloads page 1 when the activity scope is invalidated, keeping the active filter', async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => expect(rowTitles()).toHaveLength(100));

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Task completed' }));
    await waitFor(() => expect(rowTitles()).toHaveLength(100));
    const callsBeforeInvalidation = mockFetchActivities.mock.calls.length;

    fireEvent.click(screen.getByRole('button', { name: 'invalidate activity' }));
    await waitFor(() =>
      expect(mockFetchActivities.mock.calls.length).toBe(callsBeforeInvalidation + 1),
    );
    expect(mockFetchActivities).toHaveBeenLastCalledWith({ type: 'task_completed', from: 0, limit: 100 });
  });

  it('ignores a second load-more click while the next page is in flight', async () => {
    const pageTwo = deferred<ActivityLog[]>();
    mockFetchActivities.mockImplementation((options?: { from?: number; limit?: number }) => {
      if ((options?.from ?? 0) === 0) {
        return Promise.resolve(paginate(options));
      }
      return pageTwo.promise;
    });

    renderPage();
    await waitFor(() => expect(rowTitles()).toHaveLength(100));

    const more = screen.getByRole('button', { name: 'Load more' });
    fireEvent.click(more);
    fireEvent.click(more);
    expect(mockFetchActivities).toHaveBeenCalledTimes(2);

    pageTwo.resolve(ALL_LOGS.slice(100, 200));
    await waitFor(() => expect(rowTitles()).toHaveLength(200));
    expect(mockFetchActivities).toHaveBeenCalledTimes(2);
  });
});
