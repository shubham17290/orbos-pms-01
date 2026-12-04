// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();
const mockUpdateTask = vi.fn<(id: string, input: unknown) => Promise<Task>>(
  async () => undefined as unknown as Task,
);

vi.mock('@/hooks/use-planner-data', () => ({
  useTasks: () => mockUseTasks(),
  useGoals: () => mockUseGoals(),
  // Events arrived with migration 8; these fixtures have none.
  useEvents: () => ({ data: [], loading: false, error: null, reload: () => {} }),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/tasks.service', () => ({
  updateTask: (id: string, input: unknown) => mockUpdateTask(id, input),
}));
vi.mock('@/features/tasks/components/task-form-dialog', () => ({
  TaskFormDialog: () => null,
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import CalendarPage from '../page';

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

function makeGoal(overrides: Partial<Goal> & { id: string; title: string }): Goal {
  return {
    description: '',
    category: 'health_fitness',
    priority: 'high',
    status: 'active',
    startDate: '2026-01-01',
    targetDate: null,
    progress: 0,
    manualProgress: 0,
    milestones: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function dayKey(dayOfMonth: number): string {
  const now = new Date();
  return toDateKey(new Date(now.getFullYear(), now.getMonth(), dayOfMonth));
}

describe('CalendarPage goals and copy (M12)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTasks.mockReturnValue({
      data: [
        makeTask({ id: 't-15', title: 'Mid-month task', dueDate: dayKey(15) }),
        makeTask({ id: 't-undated', title: 'Undated task', dueDate: null }),
      ],
      loading: false,
      error: null,
      reload: () => {},
    });
    mockUseGoals.mockReturnValue({
      data: [makeGoal({ id: 'g-18', title: 'Run a marathon', targetDate: dayKey(18) })],
      loading: false,
      error: null,
      reload: () => {},
    });
  });

  it('offers both "Add task" and "Add event" (updated by migration 8: the calendar now hosts scheduled events, spec Module 06)', async () => {
    const user = userEvent.setup();
    render(<CalendarPage />);
    await user.click(screen.getByText('15'));
    expect(screen.getByText('Mid-month task')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add event' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Add task' }).length).toBeGreaterThan(0);
  });

  it('shows goal target dates in the day detail panel (M12)', async () => {
    const user = userEvent.setup();
    render(<CalendarPage />);

    await user.click(screen.getByText('18'));
    expect(screen.getByText('Goals due')).toBeInTheDocument();
    expect(screen.getByText('Run a marathon')).toBeInTheDocument();
  });

  it('notes that tasks with no due date do not appear on the calendar (M12)', async () => {
    render(<CalendarPage />);
    expect(await screen.findByText(/has no due date and doesn’t appear on the calendar/)).toBeInTheDocument();
    // The undated task itself is not listed in the day detail panel.
    expect(screen.queryByText('Undated task')).toBeNull();
  });
});
