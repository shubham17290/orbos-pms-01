// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockInvalidate = vi.fn();
const mockNotFound = vi.fn();
const mockPush = vi.fn();
const mockUseGoal = vi.fn();
const mockUseTasks = vi.fn();
const mockDeleteMilestone = vi.fn();
const mockDeleteGoal = vi.fn();
const mockUpdateMilestone = vi.fn();
const mockCreateMilestone = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
vi.mock('@/hooks/use-planner-data', () => ({
  useGoal: (...args: unknown[]) => mockUseGoal(...args),
  useTasks: (...args: unknown[]) => mockUseTasks(...args),
}));
vi.mock('@backend/services/goals.service', () => ({
  deleteGoal: (...args: unknown[]) => mockDeleteGoal(...args),
  createMilestone: (...args: unknown[]) => mockCreateMilestone(...args),
  updateMilestone: (...args: unknown[]) => mockUpdateMilestone(...args),
  deleteMilestone: (...args: unknown[]) => mockDeleteMilestone(...args),
}));
vi.mock('@/features/tasks/components/task-form-dialog', () => ({
  TaskFormDialog: () => null,
}));
vi.mock('@/features/goals/components/goal-form-dialog', () => ({
  GoalFormDialog: () => null,
}));
vi.mock('next/navigation', () => ({
  notFound: (...args: unknown[]) => mockNotFound(...args),
  useRouter: () => ({ back: vi.fn(), push: mockPush }),
}));

import GoalDetailPage from '../[id]/page';

function goalFixture(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    title: 'Learn Spanish',
    description: 'Become conversational',
    category: 'personal_development',
    priority: 'high',
    status: 'active',
    startDate: null,
    targetDate: null,
    progress: 20,
    manualProgress: 20,
    milestones: [],
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Do lesson 1',
    description: '',
    status: 'completed',
    priority: 'medium',
    category: 'Study',
    dueDate: null,
    dueTime: null,
    goalId: 'goal-1',
    parentTaskId: null,
    completedAt: '2026-11-22T00:00:00.000Z',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function resource<T>(data: T | null, error: string | null = null) {
  return { data, loading: false, error, reload: vi.fn() };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockNotFound.mockImplementation(() => {
    throw new Error('NEXT_NOT_FOUND');
  });
  mockDeleteMilestone.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

function renderPage() {
  return render(<GoalDetailPage params={{ id: 'goal-1' }} searchParams={{}} />);
}

describe('goal detail load states (M13)', () => {
  it('shows an error/retry panel — not the 404 page — when loading fails', async () => {
    mockUseGoal.mockReturnValue(resource<Goal | null>(null, 'Network down'));
    mockUseTasks.mockReturnValue(resource<Task[]>([]));
    renderPage();
    expect(await screen.findByText('Unable to load this goal.')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it('calls notFound only when the load succeeds with no goal', () => {
    mockUseGoal.mockReturnValue(resource<Goal | null>(null));
    mockUseTasks.mockReturnValue(resource<Task[]>([]));
    expect(() => renderPage()).toThrow('NEXT_NOT_FOUND');
    expect(mockNotFound).toHaveBeenCalled();
  });
});

describe('linked tasks and shared progress (M2)', () => {
  it('lists the linked top-level tasks and shows linked-task-%', async () => {
    mockUseGoal.mockReturnValue(resource<Goal | null>(goalFixture({ manualProgress: 20 })));
    mockUseTasks.mockReturnValue(
      resource<Task[]>([
        taskFixture({ id: 't1', title: 'Do lesson 1', status: 'completed' }),
        taskFixture({ id: 't2', title: 'Read chapter 2', status: 'todo', dueDate: '2026-11-30' }),
        taskFixture({ id: 't3', title: 'Subtask detail', parentTaskId: 't1' }),
        taskFixture({ id: 't4', title: 'Other goal task', goalId: 'goal-2' }),
      ]),
    );
    renderPage();
    // 1 of 2 top-level linked tasks done = 50% (not the manual 20%).
    expect(await screen.findByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Do lesson 1')).toBeInTheDocument();
    expect(screen.getByText('Read chapter 2')).toBeInTheDocument();
    expect(screen.queryByText('Subtask detail')).not.toBeInTheDocument();
    expect(screen.queryByText('Other goal task')).not.toBeInTheDocument();
    expect(screen.queryByText('No tasks linked to this goal yet.')).not.toBeInTheDocument();
  });

  it('shows the empty state when no tasks are linked', async () => {
    mockUseGoal.mockReturnValue(resource<Goal | null>(goalFixture()));
    mockUseTasks.mockReturnValue(resource<Task[]>([]));
    renderPage();
    expect(await screen.findByText('No tasks linked to this goal yet.')).toBeInTheDocument();
    expect(screen.getByText('20%')).toBeInTheDocument();
  });
});

describe('milestone delete confirmation (M10)', () => {
  it('asks in the shared ConfirmDialog instead of window.confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    mockUseGoal.mockReturnValue(
      resource<Goal | null>(
        goalFixture({
          milestones: [
            {
              id: 'm1',
              goalId: 'goal-1',
              title: 'Finish A1',
              completed: false,
              dueDate: null,
              position: 1,
            },
          ],
        }),
      ),
    );
    mockUseTasks.mockReturnValue(resource<Task[]>([]));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete milestone' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Delete milestone?')).toBeInTheDocument();
    expect(within(dialog).getByText('Delete "Finish A1"? This cannot be undone.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete milestone' }));
    await waitFor(() => expect(mockDeleteMilestone).toHaveBeenCalledWith('m1'));
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
