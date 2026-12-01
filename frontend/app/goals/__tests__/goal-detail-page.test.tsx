// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GoalDetailPage from '../[id]/page';
import type { Goal, Milestone } from '@backend/types/planner';

const createMilestone = vi.fn();
const updateMilestone = vi.fn();
const deleteMilestone = vi.fn();
const deleteGoal = vi.fn();
const notifyDataChanged = vi.fn();
const invalidate = vi.fn();
const push = vi.fn();

vi.mock('@backend/services/goals.service', () => ({
  deleteGoal: (...args: unknown[]) => deleteGoal(...args),
  createMilestone: (...args: unknown[]) => createMilestone(...args),
  updateMilestone: (...args: unknown[]) => updateMilestone(...args),
  deleteMilestone: (...args: unknown[]) => deleteMilestone(...args),
}));

const useGoalMock = vi.fn();
const useGoalsMock = vi.fn();
const useTasksMock = vi.fn();

vi.mock('@/hooks/use-planner-data', () => ({
  useGoal: (...args: unknown[]) => useGoalMock(...args),
  useGoals: (...args: unknown[]) => useGoalsMock(...args),
  useTasks: (...args: unknown[]) => useTasksMock(...args),
}));

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged, invalidate }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: vi.fn(), push }),
  notFound: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const milestoneFixture: Milestone = {
  id: 'm-1',
  goalId: 'goal-1',
  title: 'Buy shoes',
  completed: false,
  dueDate: null,
  position: 1,
};

const goalFixture: Goal = {
  id: 'goal-1',
  title: 'Run a marathon',
  description: 'Train for 26.2 miles',
  category: 'health_fitness',
  priority: 'high',
  status: 'active',
  startDate: '2026-01-01',
  targetDate: '2026-12-31',
  progress: 0,
  manualProgress: 0,
  milestones: [milestoneFixture],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  useGoalMock.mockReturnValue({ loading: false, error: null, data: goalFixture });
  useGoalsMock.mockReturnValue({ loading: false, error: null, data: [] });
  useTasksMock.mockReturnValue({ loading: false, error: null, data: [] });
  createMilestone.mockResolvedValue({ ...milestoneFixture, id: 'm-2', title: 'First draft' });
  updateMilestone.mockResolvedValue(undefined);
  deleteMilestone.mockResolvedValue(undefined);
  deleteGoal.mockResolvedValue(undefined);
});

afterEach(() => cleanup());

function renderPage() {
  return render(<GoalDetailPage params={{ id: 'goal-1' }} searchParams={{}} />);
}

describe('GoalDetailPage milestones', () => {
  it('"Add milestone" opens a dialog and submitting calls createMilestone', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Add milestone' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('New milestone')).toBeInTheDocument();

    await user.type(within(dialog).getByPlaceholderText('e.g. Finish the first draft'), 'Run 5k without stopping');
    await user.click(within(dialog).getByRole('button', { name: 'Add milestone' }));

    await waitFor(() => {
      expect(createMilestone).toHaveBeenCalledWith({
        goalId: 'goal-1',
        title: 'Run 5k without stopping',
        dueDate: null,
      });
    });
    expect(updateMilestone).not.toHaveBeenCalled();
  });

  it('editing a milestone opens the same dialog pre-filled and calls updateMilestone', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Edit milestone' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Edit milestone')).toBeInTheDocument();
    const titleInput = within(dialog).getByPlaceholderText('e.g. Finish the first draft');
    expect(titleInput).toHaveValue('Buy shoes');

    await user.clear(titleInput);
    await user.type(titleInput, 'Buy running shoes');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateMilestone).toHaveBeenCalledWith('m-1', {
        title: 'Buy running shoes',
        dueDate: null,
      });
    });
    expect(createMilestone).not.toHaveBeenCalled();
  });
});
