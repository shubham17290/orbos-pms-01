// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addMonths, getDay, startOfMonth } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockUseTasks = vi.fn();
const mockUseGoals = vi.fn();
const mockUpdateTask = vi.fn(async (_id: string, _input: unknown) => undefined as unknown as Task);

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

function dayKey(dayOfMonth: number): string {
  const now = new Date();
  return toDateKey(new Date(now.getFullYear(), now.getMonth(), dayOfMonth));
}

describe('CalendarPage (C3, H7)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseGoals.mockReturnValue({ data: [] as Goal[], loading: false, error: null, reload: () => {} });
    mockUseTasks.mockReturnValue({
      data: [
        makeTask({ id: 't-15', title: 'Mid-month task', dueDate: dayKey(15) }),
        makeTask({ id: 't-20', title: 'Later task', dueDate: dayKey(20) }),
      ],
      loading: false,
      error: null,
      reload: () => {},
    });
  });

  it('shows dots on days with tasks and highlights the selected day', async () => {
    const user = userEvent.setup();
    const { container } = render(<CalendarPage />);

    // Dots: the day-15 and day-20 cells contain a dot, an empty day does not.
    const cellFor = (day: string) => screen.getByText(day).closest('div') as HTMLElement;
    expect(cellFor('15').querySelector('[class*="rounded-full"]')).not.toBeNull();
    expect(cellFor('20').querySelector('[class*="rounded-full"]')).not.toBeNull();
    expect(cellFor('16').querySelector('[class*="rounded-full"]')).toBeNull();

    // Clicking day 15 selects it: highlighted + its task shown in the detail panel.
    await user.click(screen.getByText('15'));
    expect(cellFor('15').classList.contains('bg-primary')).toBe(true);
    expect(screen.getByText('Mid-month task')).toBeInTheDocument();
    expect(container).toBeTruthy();
  });

  it('pads leading blank cells so the 1st lands under its weekday (H7)', async () => {
    const user = userEvent.setup();
    const { container } = render(<CalendarPage />);
    const nextMonthStart = startOfMonth(addMonths(new Date(), 1));
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    const blanks = container.querySelectorAll('div[aria-hidden="true"]');
    expect(blanks.length).toBe(getDay(nextMonthStart));
  });
});
