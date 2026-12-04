// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { format } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import type { Habit, HabitEntry } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockFetchAllHabits = vi.fn();
const mockFetchHabitEntries = vi.fn();
const mockComputeStreak = vi.fn();
const mockToggleHabitEntry = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/habits.service', () => ({
  fetchHabits: async () => mockFetchAllHabits(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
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

import HabitsPage from '../page';

function habitFixture(): Habit {
  const now = new Date();
  return {
    id: 'habit-1',
    name: 'Read 20 pages',
    description: 'Daily reading',
    category: 'Personal Development',
    frequency: 'daily',
    targetDays: [],
    // The calendar disables future days, so the toggle tests target the
    // previous month (always fully past, whatever day the suite runs on).
    // The habit must start on or before that month's days to apply.
    startDate: toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    reminderPreference: false,
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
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

describe('HabitsPage monthly calendar (C4)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchAllHabits.mockResolvedValue([habitFixture()]);
    mockFetchHabitEntries.mockResolvedValue([entryFixture(dayKey(15))]);
    mockComputeStreak.mockResolvedValue({ current: 3, longest: 5 });
    mockToggleHabitEntry.mockResolvedValue(entryFixture(dayKey(16)));
  });

  it('heatmap shows the completed day (not 0%) and a day click toggles with a yyyy-MM-dd key', async () => {
    const { container } = render(<HabitsPage />);

    // Helpers target the previous month (always fully past) — move the
    // calendar there before looking for day cells.
    fireEvent.click(await screen.findByRole('button', { name: 'Previous month' }));

    // Day 15 has the only completed entry: 1/1 complete, highlighted cell.
    const doneCell = await screen.findByTitle(cellTitle(15, 1, 1));
    expect(doneCell.classList.contains('bg-success/10')).toBe(true);

    // Clicking an incomplete day (16th) toggles that habit for that exact date key.
    const openCell = screen.getByTitle(cellTitle(16, 0, 1));
    expect(openCell).toBeInTheDocument();
    fireEvent.click(openCell);
    expect(mockToggleHabitEntry).toHaveBeenCalledWith('habit-1', dayKey(16), true);
    expect(container).toBeTruthy();
  });

  it('shows the error panel with Retry when loading fails (H9)', async () => {
    mockFetchAllHabits.mockRejectedValueOnce(new Error('Network down'));
    render(<HabitsPage />);
    expect(await screen.findByText('Unable to load data.')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
