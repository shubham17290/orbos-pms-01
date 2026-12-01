// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockInvalidate = vi.fn();
const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();
const mockGetTaskParam = vi.fn();
const mockScrollIntoView = vi.fn();

vi.mock('next/navigation', () => ({
  useSearchParams: () => ({ get: (key: string) => mockGetTaskParam(key) }),
}));
vi.mock('@/hooks/use-planner-data', () => ({
  useTasks: () => mockUseTasks(),
  useGoals: () => mockUseGoals(),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
vi.mock('@backend/services/tasks.service', () => ({
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock('@/features/tasks/components/task-form-dialog', () => ({
  TaskFormDialog: () => null,
}));
vi.mock('@/features/tasks/components/task-kanban', () => ({
  TaskKanban: () => null,
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import TasksPage from '../page';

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

describe('TasksPage search deep-link (M6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTaskParam.mockImplementation((key: string) => (key === 'task' ? 'task-2' : null));
    Element.prototype.scrollIntoView = mockScrollIntoView;
    mockUseGoals.mockReturnValue({ data: [] as Goal[], loading: false, error: null, reload: () => {} });
    mockUseTasks.mockReturnValue({
      data: [
        makeTask({ id: 'task-1', title: 'Today task', dueDate: toDateKey(new Date()) }),
        // Completed and due yesterday: the "Today" filter would normally hide it.
        makeTask({ id: 'task-2', title: 'Linked task', status: 'completed', dueDate: toDateKey(addDays(new Date(), -1)) }),
      ],
      loading: false,
      error: null,
      reload: () => {},
    });
  });
  afterEach(() => cleanup());

  it('reads ?task=<id>, highlights that task, and scrolls it into view', async () => {
    render(<TasksPage />);

    const row = await screen.findByText('Linked task');
    const item = row.closest('li') as HTMLElement;
    expect(item.id).toBe('task-task-2');
    expect(item.classList.contains('ring-2')).toBe(true);

    await waitFor(() => {
      expect(mockScrollIntoView).toHaveBeenCalled();
    });
  });

  it('keeps the deep-linked task visible even when the active filter would hide it', async () => {
    const user = userEvent.setup();
    render(<TasksPage />);

    await screen.findByText('Linked task');
    await user.selectOptions(screen.getByRole('combobox'), 'today');

    // The completed, yesterday-due task is still listed because it is the link target.
    expect(screen.getByText('Linked task')).toBeInTheDocument();
    expect(screen.getByText('Today task')).toBeInTheDocument();
  });

  it('shows no highlight when there is no ?task param', async () => {
    mockGetTaskParam.mockReturnValue(null);
    render(<TasksPage />);

    await screen.findByText('Today task');
    const item = screen.getByText('Today task').closest('li') as HTMLElement;
    expect(item.classList.contains('ring-2')).toBe(false);
    expect(mockScrollIntoView).not.toHaveBeenCalled();
  });
});
