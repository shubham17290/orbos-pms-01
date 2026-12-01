// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Goal } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockInvalidate = vi.fn();
const mockOnOpenChange = vi.fn();
const mockCreateGoal = vi.fn();
const mockUpdateGoal = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  scopeForResourceKey: () => 'global',
  useDataRefresh: () => ({ version: 0, scopeVersions: {}, notifyDataChanged: mockNotify, invalidate: mockInvalidate }),
}));
vi.mock('@backend/services/goals.service', () => ({
  createGoal: (...args: unknown[]) => mockCreateGoal(...args),
  updateGoal: (...args: unknown[]) => mockUpdateGoal(...args),
}));

import { GoalFormDialog } from '@/features/goals/components/goal-form-dialog';

function goalFixture(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    title: 'Learn Spanish',
    description: '',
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

beforeEach(() => {
  vi.clearAllMocks();
  mockCreateGoal.mockResolvedValue(undefined);
  mockUpdateGoal.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe('goal form progress field (M2)', () => {
  it('sends the edited progress when updating a milestone-less goal', async () => {
    render(<GoalFormDialog open onOpenChange={mockOnOpenChange} goal={goalFixture()} />);
    const progress = await screen.findByLabelText('Progress (%)');
    expect(progress).toHaveValue(20);
    fireEvent.change(progress, { target: { value: '70' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(mockUpdateGoal).toHaveBeenCalledWith(
        'goal-1',
        expect.objectContaining({ progress: 70 }),
      ),
    );
  });

  it('sends the progress when creating a goal', async () => {
    render(<GoalFormDialog open onOpenChange={mockOnOpenChange} goal={null} />);
    fireEvent.change(await screen.findByLabelText('Title'), {
      target: { value: 'Run a marathon' },
    });
    const progress = screen.getByLabelText('Progress (%)');
    fireEvent.change(progress, { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create goal' }));
    await waitFor(() =>
      expect(mockCreateGoal).toHaveBeenCalledWith(expect.objectContaining({ progress: 40 })),
    );
  });

  it('hides the progress field for a goal with milestones (progress is derived)', async () => {
    render(
      <GoalFormDialog
        open
        onOpenChange={mockOnOpenChange}
        goal={goalFixture({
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
        })}
      />,
    );
    expect(await screen.findByText('Edit goal')).toBeInTheDocument();
    expect(screen.queryByLabelText('Progress (%)')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(mockUpdateGoal).toHaveBeenCalledWith('goal-1', expect.anything()));
    const patch = mockUpdateGoal.mock.calls[0][1] as Record<string, unknown>;
    expect(patch).not.toHaveProperty('progress');
  });

  it('rejects progress above 100 in the form', async () => {
    render(<GoalFormDialog open onOpenChange={mockOnOpenChange} goal={goalFixture()} />);
    const progress = await screen.findByLabelText('Progress (%)');
    fireEvent.change(progress, { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Progress cannot be above 100');
    expect(mockUpdateGoal).not.toHaveBeenCalled();
  });
});
