// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Task } from '@backend/types/planner';

const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();
const mockUseEvents = vi.fn();

vi.mock('@/hooks/use-planner-data', () => ({
  useTasks: () => mockUseTasks(),
  useGoals: () => mockUseGoals(),
  useEvents: () => mockUseEvents(),
}));

const EVENT_FIXTURES = [
      {
        id: 'event-1',
        title: 'Study group',
        description: '',
        category: 'Study',
        startTime: '2026-12-04T04:30:00.000Z',
        endTime: '2026-12-04T05:30:00.000Z',
        allDay: false,
        createdAt: '2026-12-04T00:00:00.000Z',
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
      {
        id: 'event-2',
        title: 'Public holiday',
        description: '',
        category: 'General',
        startTime: '2026-12-25T00:00:00.000Z',
        endTime: '2026-12-25T23:59:59.000Z',
        allDay: true,
        createdAt: '2026-12-04T00:00:00.000Z',
        updatedAt: '2026-12-04T00:00:00.000Z',
      },
];
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: vi.fn() }),
}));
vi.mock('@backend/services/auth.service', () => ({
  getCurrentUser: async () => null,
}));
vi.mock('@backend/services/tasks.service', () => ({
  updateTask: vi.fn(),
}));

import PlannerPage from '../page';

const TZ_OFFSET = new Date().getTimezoneOffset();

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    goalId: null,
    parentTaskId: null,
    title: 'Submit assignment',
    description: '',
    status: 'todo',
    priority: 'high',
    category: 'Academic',
    dueDate: '2026-12-04',
    dueTime: '23:59:00',
    completedAt: null,
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

describe('PlannerPage day timeline (Phase 05 remainder)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTasks.mockReturnValue({ data: [taskFixture()], loading: false, error: null, reload: vi.fn() });
    mockUseGoals.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
    mockUseEvents.mockReturnValue({ data: EVENT_FIXTURES, loading: false, error: null, reload: vi.fn() });
  });

  it('shows scheduled events and task deadlines as visibly different entries (spec M10)', async () => {
    render(<PlannerPage />);
    expect(await screen.findByText('Study group')).toBeInTheDocument();
    // One labelled "Scheduled" chip for the event…
    const scheduledBadges = screen.getAllByText('Scheduled');
    expect(scheduledBadges.length).toBeGreaterThanOrEqual(1);
    // …and one labelled "Deadline" chip for the task.
    expect(screen.getByText('Deadline')).toBeInTheDocument();
    // The header separates the two counts.
    expect(screen.getByText(/event scheduled · 1 deadline/)).toBeInTheDocument();
  });

  it('keeps the timed event first and the untimed entries later in the day timeline', async () => {
    render(<PlannerPage />);
    // The event's clock time appears before the deadline's 23:59.
    const order = screen.getAllByText(/Scheduled|Deadline/).map((node) => node.textContent);
    expect(order[0]).toBe('Scheduled');
    expect(order[order.length - 1]).toBe('Deadline');
  });

  it('shows an honest empty state when the day has neither events nor deadlines', async () => {
    mockUseTasks.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
    mockUseEvents.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
    render(<PlannerPage />);
    expect(await screen.findByText('Nothing planned')).toBeInTheDocument();
    // The selected date is today, so the honest empty state says so.
    expect(screen.getByText('Enjoy your free time!')).toBeInTheDocument();
  });

  it('has a Month view button and it renders the month grid', async () => {
    const user = userEvent.setup();
    render(<PlannerPage />);
    await user.click(await screen.findByRole('button', { name: 'Month view' }));
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    const dayCells = screen.getAllByRole('button', { name: /events, \d+ tasks due|0 events/ });
    expect(dayCells.length).toBe(42);
  });
});
