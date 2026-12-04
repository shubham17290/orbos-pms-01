// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { Habit, HabitEntry } from '@backend/types/planner';

// jsdom has no ResizeObserver; recharts' ResponsiveContainer requires one.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

const mockNotify = vi.fn();
const mockFetchGoals = vi.fn();
const mockFetchTasks = vi.fn();
const mockFetchHabits = vi.fn();
const mockFetchEntries = vi.fn();
const mockFetchActivities = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/goals.service', () => ({
  fetchGoals: () => mockFetchGoals(),
  fetchGoal: async () => null,
}));
vi.mock('@backend/services/tasks.service', () => ({
  fetchTasks: () => mockFetchTasks(),
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));

const goalFixture = {
  id: 'g1',
  title: 'Learn Spanish',
  description: '',
  category: 'personal_development',
  priority: 'high',
  status: 'active',
  startDate: null,
  targetDate: null,
  progress: 40,
  manualProgress: 40,
  milestones: [],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const taskFixtures = [
  {
    id: 't1',
    title: 'Do lesson 1',
    description: '',
    status: 'completed',
    priority: 'medium',
    category: 'Study',
    dueDate: null,
    dueTime: null,
    goalId: 'g1',
    parentTaskId: null,
    completedAt: new Date().toISOString(),
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 't2',
    title: 'Do lesson 2',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'Study',
    dueDate: '2020-01-01',
    dueTime: null,
    goalId: 'g1',
    parentTaskId: null,
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];
vi.mock('@backend/services/habits.service', () => ({
  fetchHabits: () => mockFetchHabits(),
  fetchHabitEntriesForHabits: () => mockFetchEntries(),
  createHabit: vi.fn(),
  updateHabit: vi.fn(),
  deleteHabit: vi.fn(),
  toggleHabitEntry: vi.fn(),
  fetchHabitEntries: vi.fn(),
  computeStreak: vi.fn(),
}));
vi.mock('@backend/services/activity.service', () => ({
  fetchActivities: () => mockFetchActivities(),
  addActivityLog: vi.fn(),
}));

import InsightsPage from '../page';

function habitFixture(): Habit {
  return {
    id: 'h1',
    name: 'Read 20 pages',
    description: '',
    category: 'Personal Development',
    frequency: 'daily',
    targetDays: [],
    startDate: '2026-12-01',
    reminderPreference: false,
    active: true,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
}

function entryFixture(date: string): HabitEntry {
  return { id: `e-${date}`, habitId: 'h1', date, completed: true, createdAt: '2026-12-01T00:00:00.000Z' };
}

describe('InsightsPage', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    const today = new Date();
    const iso = (d: Date) => d.toISOString();
    mockFetchGoals.mockResolvedValue([goalFixture]);
    mockFetchTasks.mockResolvedValue(taskFixtures);
    mockFetchHabits.mockResolvedValue([habitFixture()]);
    mockFetchEntries.mockResolvedValue({ h1: [entryFixture(iso(today).slice(0, 10))] });
    mockFetchActivities.mockResolvedValue([
      { type: 'task_completed', createdAt: iso(today) },
    ]);
  });

  it('renders real-data metric cards and the definitions section', async () => {
    render(<InsightsPage />);
    expect(await screen.findByText('Completion rate (30d)')).toBeInTheDocument();
    expect(screen.getByText('Overdue tasks')).toBeInTheDocument();
    // Appears in the metric card and again in the Definitions section.
    expect(screen.getAllByText('Avg active goal progress').length).toBeGreaterThan(0);
    expect(screen.getByText('Definitions')).toBeInTheDocument();
    // The overdue StatCard reflects the real overdue task fixture (due
    // 2020): the card root (card-elevated) holds both the title and the
    // rendered value "1".
    const overdueCard = screen.getByText('Overdue tasks').closest('.card-elevated');
    expect(overdueCard?.textContent).toContain('Overdue tasks');
    expect(overdueCard?.textContent).toContain('1');
    // Habit consistency lists the habit with its definition footnote.
    expect(await screen.findByText('Read 20 pages')).toBeInTheDocument();
    expect(screen.getByText(/completed check-ins ÷ days the habit applied/i)).toBeInTheDocument();
  });

  it('shows the honest empty state when there is no data at all', async () => {
    mockFetchGoals.mockResolvedValue([]);
    mockFetchTasks.mockResolvedValue([]);
    mockFetchHabits.mockResolvedValue([]);
    mockFetchEntries.mockResolvedValue({});
    render(<InsightsPage />);
    expect(await screen.findByText('No data to analyze yet')).toBeInTheDocument();
  });
});
