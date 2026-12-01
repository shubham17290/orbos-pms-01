// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, startOfWeek } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockInvalidate = vi.fn();
const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();

vi.mock('@/hooks/use-planner-data', () => ({
  useTasks: () => mockUseTasks(),
  useGoals: () => mockUseGoals(),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
vi.mock('@backend/services/auth.service', () => ({
  getCurrentUser: async () => null,
}));
vi.mock('@/features/tasks/components/task-form-dialog', () => ({
  TaskFormDialog: () => null,
}));

import PlannerPage from '../page';

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  return {
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'General',
    dueDate: null,
    dueTime: null,
    goalId: null,
    parentTaskId: null,
    completedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

const emptyGoals: Goal[] = [];

describe('PlannerPage week view (C2)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseGoals.mockReturnValue({ data: emptyGoals, loading: false, error: null, reload: () => {} });
  });

  it('shows tasks due that week under the correct day, and not tasks outside the week', async () => {
    const user = userEvent.setup();
    const today = new Date();
    const weekStart = startOfWeek(today, { weekStartsOn: 1 });
    const midweekKey = toDateKey(addDays(weekStart, 2));
    const outsideKey = toDateKey(addDays(weekStart, 14));
    mockUseTasks.mockReturnValue({
      data: [
        makeTask({ id: 't-mid', title: 'Midweek task', dueDate: midweekKey }),
        makeTask({ id: 't-today', title: 'Today task', dueDate: toDateKey(today) }),
        makeTask({ id: 't-far', title: 'Far task', dueDate: outsideKey }),
      ],
      loading: false,
      error: null,
      reload: () => {},
    });

    render(<PlannerPage />);

    // Day view (default) shows today's task.
    expect(screen.getByText('Today task')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Week view' }));

    expect(screen.getByText('Midweek task')).toBeInTheDocument();
    expect(screen.getByText('Today task')).toBeInTheDocument();
    expect(screen.queryByText('Far task')).not.toBeInTheDocument();
  });

  it('shows the error panel with Retry when loading fails (H9)', async () => {
    mockUseTasks.mockReturnValue({ data: null, loading: false, error: 'Network down', reload: () => {} });
    render(<PlannerPage />);
    expect(screen.getByText('Unable to load data.')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
