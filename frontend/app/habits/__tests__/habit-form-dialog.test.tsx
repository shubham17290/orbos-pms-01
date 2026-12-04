// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import type { Habit, HabitEntry } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockFetchAllHabits = vi.fn();
const mockFetchHabitEntries = vi.fn();
const mockComputeStreak = vi.fn();
const mockToggleHabitEntry = vi.fn();
const mockCreateHabit = vi.fn();
const mockUpdateHabit = vi.fn();
const mockDeleteHabit = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/habits.service', () => ({
  fetchHabits: async () => mockFetchAllHabits(),
  createHabit: (...args: unknown[]) => mockCreateHabit(...args),
  updateHabit: (...args: unknown[]) => mockUpdateHabit(...args),
  deleteHabit: (...args: unknown[]) => mockDeleteHabit(...args),
  toggleHabitEntry: (...args: unknown[]) => mockToggleHabitEntry(...args),
  fetchHabitEntries: (...args: unknown[]) => mockFetchHabitEntries(...args),
  // The page loads entries through the batched call; derive the grouped
  // map from the same per-habit mock so existing fixtures keep working.
  fetchHabitEntriesForHabits: async (ids: string[]) => {
    const grouped: Record<string, unknown[]> = {};
    for (const id of ids) grouped[id] = await mockFetchHabitEntries(id);
    return grouped;
  },
  computeStreak: (...args: unknown[]) => mockComputeStreak(...args),
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

import HabitsPage from '../page';

function habitFixture(overrides: Partial<Habit> = {}): Habit {
  const now = new Date();
  return {
    id: 'habit-1',
    name: 'Read 20 pages',
    description: 'Daily reading',
    category: 'Personal Development',
    frequency: 'daily',
    targetDays: [],
    // Calendar toggle tests navigate to the previous month (always fully
    // past): the habit must start on or before that month's days to apply.
    startDate: toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    reminderPreference: false,
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

function entryFixture(date: string): HabitEntry {
  return {
    id: 'entry-1',
    habitId: 'habit-1',
    date,
    completed: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  };
}

function dayKey(dayOfMonth: number): string {
  const now = new Date();
  return toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, dayOfMonth));
}

function cellTitle(dayOfMonth: number, done: number, total: number): string {
  const now = new Date();
  return `${format(new Date(now.getFullYear(), now.getMonth() - 1, dayOfMonth), 'MMM d')}: ${done}/${total} complete`;
}

describe('HabitsPage form dialog (M3, M4, M8)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchAllHabits.mockResolvedValue([habitFixture()]);
    mockFetchHabitEntries.mockResolvedValue([]);
    mockComputeStreak.mockResolvedValue({ current: 0, longest: 0 });
    mockCreateHabit.mockResolvedValue(habitFixture());
    mockUpdateHabit.mockResolvedValue(undefined);
  });

  it('has no "Enable reminders" checkbox (M3) and creates with reminderPreference false', async () => {
    const user = userEvent.setup();
    render(<HabitsPage />);
    // The page loads its habits asynchronously — wait for the content.
    await user.click(await screen.findByRole('button', { name: 'New habit' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('Enable reminders')).toBeNull();

    await user.type(screen.getByPlaceholderText('e.g. Read 20 pages'), 'Meditate');
    await user.click(screen.getByRole('button', { name: 'Create habit' }));

    await waitFor(() => {
      expect(mockCreateHabit).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Meditate', reminderPreference: false }),
      );
    });
  });

  it('blocks saving a weekly habit with no target days and shows a validation error (M4)', async () => {
    const user = userEvent.setup();
    mockFetchAllHabits.mockResolvedValue([
      habitFixture({ frequency: 'weekly', targetDays: [1] }),
    ]);
    render(<HabitsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit habit' }));
    const dialog = screen.getByRole('dialog');

    // Deselect the only target day (Monday).
    await user.click(screen.getByRole('button', { name: 'Target day Mon' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Select at least one target day');
    expect(mockUpdateHabit).not.toHaveBeenCalled();

    // Re-selecting a day clears the error and the save goes through.
    await user.click(screen.getByRole('button', { name: 'Target day Mon' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(mockUpdateHabit).toHaveBeenCalledWith(
        'habit-1',
        expect.objectContaining({ targetDays: [1] }),
      );
    });
    expect(dialog).toBeTruthy();
  });
});

describe('HabitsPage monthly calendar cells (M9)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchAllHabits.mockResolvedValue([habitFixture()]);
    mockFetchHabitEntries.mockResolvedValue([entryFixture(dayKey(15))]);
    mockComputeStreak.mockResolvedValue({ current: 3, longest: 5 });
    mockToggleHabitEntry.mockResolvedValue(entryFixture(dayKey(15)));
  });

  it('calendar cells are buttons, and clicking a completed day un-completes that habit', async () => {
    render(<HabitsPage />);
    // Helpers target the previous month (always fully past) — navigate there.
    fireEvent.click(await screen.findByRole('button', { name: 'Previous month' }));
    const doneCell = await screen.findByTitle(cellTitle(15, 1, 1));

    expect(doneCell.tagName).toBe('BUTTON');
    fireEvent.click(doneCell);
    expect(mockToggleHabitEntry).toHaveBeenCalledWith('habit-1', dayKey(15), false);
  });

  it('future dates cannot be toggled', async () => {
    const user = userEvent.setup();
    render(<HabitsPage />);
    // Move to next month: every day there is in the future.
    await user.click(await screen.findByRole('button', { name: 'Next month' }));
    const now = new Date();
    const nextMonthFirst = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const title = `${format(nextMonthFirst, 'MMM d')}: 0/1 complete`;
    const futureCell = await screen.findByTitle(title);

    expect(futureCell.tagName).toBe('BUTTON');
    expect(futureCell).toBeDisabled();
    fireEvent.click(futureCell);
    expect(mockToggleHabitEntry).not.toHaveBeenCalled();
  });
});
