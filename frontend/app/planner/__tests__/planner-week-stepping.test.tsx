// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, startOfWeek } from 'date-fns';
import { formatDateKey, toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();
const mockGetCurrentUser = vi.fn();

vi.mock('@/hooks/use-planner-data', () => ({
  useTasks: () => mockUseTasks(),
  useGoals: () => mockUseGoals(),
  // The planner reads calendar events too (Phase 05 remainder); the
  // tests below exercise task behaviour, so an empty event list is fine.
  useEvents: () => ({ data: [], loading: false, error: null, reload: vi.fn() }),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/auth.service', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));
vi.mock('@/features/tasks/components/task-form-dialog', () => ({
  TaskFormDialog: () => null,
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import PlannerPage from '../page';

function weekHeading(weekStart: Date): string {
  const weekEnd = addDays(weekStart, 6);
  return `Week of ${formatDateKey(toDateKey(weekStart), 'MMM d')} – ${formatDateKey(toDateKey(weekEnd), 'MMM d, yyyy')}`;
}

describe('PlannerPage navigation (M11)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ weekStartsOn: 1 });
    mockUseGoals.mockReturnValue({ data: [] as Goal[], loading: false, error: null, reload: () => {} });
    mockUseTasks.mockReturnValue({ data: [] as Task[], loading: false, error: null, reload: () => {} });
  });

  it('prev/next step ±7 days in Week view (not ±1 day)', async () => {
    const user = userEvent.setup();
    render(<PlannerPage />);

    await user.click(screen.getByRole('button', { name: 'Week view' }));
    const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(weekHeading(weekStart));

    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      weekHeading(addDays(weekStart, 7)),
    );

    await user.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(weekHeading(weekStart));
  });

  it('prev/next step ±1 day in Day view', async () => {
    const user = userEvent.setup();
    render(<PlannerPage />);

    const today = new Date();
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      formatDateKey(toDateKey(today), 'EEEE, MMM d, yyyy'),
    );

    await user.click(screen.getByRole('button', { name: 'Next day' }));
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      formatDateKey(toDateKey(addDays(today, 1)), 'EEEE, MMM d, yyyy'),
    );

    await user.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      formatDateKey(toDateKey(today), 'EEEE, MMM d, yyyy'),
    );
  });
});
