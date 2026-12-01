// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ActivityLog } from '@backend/types/planner';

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
const mockNotify = vi.fn();
const mockInvalidate = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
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

beforeEach(() => {
  vi.clearAllMocks();
  // Paginate like the server-side .range() would: filter by type, then slice.
  mockFetchActivities.mockImplementation(async (options?: { type?: string; from?: number; limit?: number }) => {
    const pool = options?.type ? ALL_LOGS.filter((l) => l.type === options.type) : ALL_LOGS;
    const from = options?.from ?? 0;
    const limit = options?.limit ?? pool.length;
    return pool.slice(from, from + limit);
  });
});

function rowTitles(): string[] {
  return screen.getAllByText(/^Log \d+$/).map((el) => el.textContent ?? '');
}

describe('ActivityPage pagination', () => {
  it('loads the first page (100 rows) and "Load more" appends the next page', async () => {
    const user = userEvent.setup();
    render(<ActivityPage />);
    await waitFor(() => expect(rowTitles()).toHaveLength(100));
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
    render(<ActivityPage />);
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
});
