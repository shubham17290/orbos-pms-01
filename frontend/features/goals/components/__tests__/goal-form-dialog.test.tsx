// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GoalFormDialog } from '../goal-form-dialog';
import type { Goal } from '@backend/types/planner';

const createGoal = vi.fn();
const updateGoal = vi.fn();
const notifyDataChanged = vi.fn();
const invalidate = vi.fn();

vi.mock('@backend/services/goals.service', () => ({
  createGoal: (...args: unknown[]) => createGoal(...args),
  updateGoal: (...args: unknown[]) => updateGoal(...args),
}));

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged, invalidate }),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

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
  milestones: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  createGoal.mockResolvedValue({ ...goalFixture });
  updateGoal.mockResolvedValue(undefined);
});

afterEach(() => cleanup());

describe('GoalFormDialog', () => {
  it('creates a goal in create mode', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<GoalFormDialog open onOpenChange={onOpenChange} />);

    expect(screen.getByText('New goal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create goal' })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('e.g. Complete my degree'), 'Learn Spanish');
    await user.click(screen.getByRole('button', { name: 'Create goal' }));

    await waitFor(() => {
      expect(createGoal).toHaveBeenCalledWith(expect.objectContaining({ title: 'Learn Spanish' }));
    });
    expect(updateGoal).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('updates the existing goal in edit mode instead of creating a duplicate', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<GoalFormDialog open onOpenChange={onOpenChange} goal={goalFixture} />);

    expect(screen.getByText('Edit goal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. Complete my degree')).toHaveValue('Run a marathon');

    await user.clear(screen.getByPlaceholderText('e.g. Complete my degree'));
    await user.type(screen.getByPlaceholderText('e.g. Complete my degree'), 'Run an ultramarathon');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateGoal).toHaveBeenCalledWith(
        'goal-1',
        expect.objectContaining({ title: 'Run an ultramarathon' }),
      );
    });
    expect(createGoal).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
