// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Goal } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockUpdateMilestone = vi.fn();

vi.mock('@/hooks/use-planner-data', () => ({
  useGoals: () => mockGoalsResult(),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/goals.service', () => ({
  updateMilestone: (...args: unknown[]) => mockUpdateMilestone(...args),
}));

import MilestonesPage from '../page';

let goalsResult: { data: Goal[]; loading: boolean; error: string | null; reload: ReturnType<typeof vi.fn> };
function mockGoalsResult() {
  return goalsResult;
}

function goalsFixture(): Goal[] {
  return [
    {
      id: 'goal-1',
      title: 'Master DBMS',
      description: '',
      category: 'academic',
      priority: 'high',
      status: 'active',
      startDate: null,
      targetDate: null,
      progress: 33,
      manualProgress: 0,
      milestones: [
        { id: 'm1', goalId: 'goal-1', title: 'Finish ER diagrams', completed: false, dueDate: '2026-12-01', position: 0 },
        { id: 'm2', goalId: 'goal-1', title: 'Read normalization chapter', completed: false, dueDate: '2026-12-20', position: 1 },
        { id: 'm3', goalId: 'goal-1', title: 'Practice SQL joins', completed: true, dueDate: null, position: 2 },
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ];
}

describe('MilestonesPage', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    goalsResult = { data: goalsFixture(), loading: false, error: null, reload: vi.fn() };
    mockUpdateMilestone.mockResolvedValue(undefined);
  });

  it('shows the overview stats and every milestone with its parent goal', async () => {
    render(<MilestonesPage />);
    expect(await screen.findByText('Finish ER diagrams')).toBeInTheDocument();
    expect(screen.getAllByText('Master DBMS').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Due Dec 1, 2026')).toBeInTheDocument();
    // 'Overdue' appears on the stat card AND as the badge on the overdue row.
    expect(screen.getAllByText('Overdue').length).toBeGreaterThanOrEqual(2);
  });

  it('completes a milestone through the goals service (which recalculates progress)', async () => {
    const user = userEvent.setup();
    render(<MilestonesPage />);
    await user.click(await screen.findByRole('checkbox', { name: /Mark "Read normalization chapter" as completed/ }));
    await vi.waitFor(() => {
      expect(mockUpdateMilestone).toHaveBeenCalledWith('m2', { completed: true });
      expect(mockNotify).toHaveBeenCalled();
    });
  });

  it('filters by pending / completed / overdue', async () => {
    const user = userEvent.setup();
    render(<MilestonesPage />);
    await screen.findByText('Finish ER diagrams');
    await user.click(screen.getByRole('button', { name: 'Completed' }));
    expect(screen.getByText('Practice SQL joins')).toBeInTheDocument();
    expect(screen.queryByText('Finish ER diagrams')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Overdue' }));
    expect(screen.getByText('Finish ER diagrams')).toBeInTheDocument();
    expect(screen.queryByText('Practice SQL joins')).not.toBeInTheDocument();
  });

  it('shows an honest empty state with a CTA when there are no milestones', async () => {
    goalsResult = { data: [{ ...(goalsFixture()[0] as Goal), milestones: [] }], loading: false, error: null, reload: vi.fn() };
    render(<MilestonesPage />);
    expect(await screen.findByText('No milestones yet')).toBeInTheDocument();
    expect(screen.getByText('Go to My Goals')).toBeInTheDocument();
  });
});
