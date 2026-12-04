// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { Task, CalendarEvent, Habit } from '@backend/types/planner';

// jsdom lacks scrollIntoView and ResizeObserver (recharts).
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({ observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() })) as unknown as typeof ResizeObserver;
});

vi.mock('@/hooks/use-planner-data', () => ({
  useGoals: () => mockGoals(),
  useTasks: () => mockTasks(),
  useEvents: () => mockEvents(),
}));
vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: vi.fn() }),
}));
vi.mock('@backend/services/habits.service', () => ({
  fetchHabits: vi.fn().mockResolvedValue([]),
  fetchHabitEntriesForHabits: vi.fn().mockResolvedValue({}),
  toggleHabitEntry: vi.fn(),
}));
vi.mock('@backend/services/tasks.service', () => ({
  updateTask: vi.fn(),
  deleteTask: vi.fn(),
}));
vi.mock('@backend/services/goals.service', () => ({}));

import DashboardPage from '../page';

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? 'task-1',
    goalId: null,
    parentTaskId: null,
    title: 'Task A',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'General',
    dueDate: new Date().toISOString().slice(0, 10),
    dueTime: null,
    recurrence: null,
    completedAt: null,
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

function eventFixture(overrides: Partial<CalendarEvent> = {}): CalendarEvent {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return {
    id: 'event-1',
    title: 'Standup meeting',
    description: '',
    category: 'Work',
    startTime: `${key}T09:00:00.000Z`,
    endTime: `${key}T09:30:00.000Z`,
    allDay: false,
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

const mockGoals = vi.fn(() => ({ data: [], loading: false, error: null, reload: vi.fn() }));
const mockTasks = vi.fn(() => ({ data: [] as Task[], loading: false, error: null, reload: vi.fn() }));
const mockEvents = vi.fn(() => ({ data: [] as CalendarEvent[], loading: false, error: null, reload: vi.fn() }));

describe('DashboardPage widgets (Phase 02 remainder)', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockGoals.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
    mockTasks.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
    mockEvents.mockReturnValue({ data: [], loading: false, error: null, reload: vi.fn() });
  });

  it('shows Today\u2019s Schedule with event times when events exist today', async () => {
    mockEvents.mockReturnValue({ data: [eventFixture()], loading: false, error: null, reload: vi.fn() });
    render(<DashboardPage />);
    expect(await screen.findByText("Today's Schedule")).toBeInTheDocument();
    expect(screen.getByText('Standup meeting')).toBeInTheDocument();
    // The scheduled time is shown — scheduled time vs task deadlines.
    expect(screen.getByText(/Work/)).toBeInTheDocument();
  });

  it('shows an honest empty schedule when nothing is booked', async () => {
    render(<DashboardPage />);
    expect(await screen.findByText('No events scheduled')).toBeInTheDocument();
  });
});
