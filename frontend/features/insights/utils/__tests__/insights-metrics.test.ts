import { describe, expect, it } from 'vitest';
import {
  activitySummary,
  dailyCompletionSeries,
  goalOverview,
  habitConsistency,
  overdueStats,
  taskCompletionStats,
} from '../insights-metrics';
import type { Goal, Habit, HabitEntry, Task } from '@backend/types/planner';

const TODAY = '2026-12-31';

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 't',
    title: 'A task',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'General',
    dueDate: null,
    dueTime: null,
    goalId: null,
    parentTaskId: null,
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function goal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'g',
    title: 'A goal',
    description: '',
    category: 'academic',
    priority: 'high',
    status: 'active',
    startDate: null,
    targetDate: null,
    progress: 40,
    manualProgress: 40,
    milestones: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('taskCompletionStats', () => {
  it('computes the documented completion rate (completed-in-window ÷ completed+open)', () => {
    const stats = taskCompletionStats(
      [
        task({ id: '1', status: 'completed', completedAt: '2026-12-20T10:00:00.000Z' }),
        task({ id: '2', status: 'completed', completedAt: '2026-11-01T10:00:00.000Z' }), // outside 30d window
        task({ id: '3', status: 'todo' }),
        task({ id: '4', status: 'in_progress' }),
        task({ id: '5', status: 'cancelled' }), // excluded: not pending work
        task({ id: '6', status: 'completed', completedAt: '2026-12-25T10:00:00.000Z', parentTaskId: '3' }), // subtask excluded
      ],
      TODAY,
      30,
    );
    expect(stats.completedInWindow).toBe(1);
    expect(stats.openNow).toBe(2);
    expect(stats.completionRate).toBe(33);
  });

  it('returns 0 (not NaN) when there is no work on record', () => {
    expect(taskCompletionStats([], TODAY, 30).completionRate).toBe(0);
  });
});

describe('overdueStats', () => {
  it('counts open tasks due before today; cancelled and subtasks excluded', () => {
    const stats = overdueStats(
      [
        task({ id: '1', dueDate: '2026-12-01' }),
        task({ id: '2', dueDate: '2026-12-01', status: 'cancelled' }),
        task({ id: '3', dueDate: '2026-12-01', status: 'completed' }),
        task({ id: '4', dueDate: '2026-12-01', parentTaskId: '1' }),
        task({ id: '5', dueDate: '2027-01-05' }),
      ],
      TODAY,
    );
    expect(stats.count).toBe(1);
    expect(stats.titles).toEqual(['A task']);
  });
});

describe('goalOverview', () => {
  it('averages derived progress over non-finished goals and counts statuses', () => {
    const overview = goalOverview(
      [
        goal({ id: '1', progress: 40, manualProgress: 40 }),
        goal({ id: '2', progress: 80, manualProgress: 80 }),
        goal({ id: '3', status: 'completed' }),
        goal({ id: '4', status: 'cancelled' }),
      ],
      [],
      TODAY,
      30,
    );
    expect(overview.averageActiveProgress).toBe(60);
    expect(overview.byStatus).toEqual({ active: 2, completed: 1, cancelled: 1 });
    expect(overview.completedInWindow).toBe(0);
  });

  it('counts goals completed inside the window via updatedAt', () => {
    const overview = goalOverview(
      [goal({ id: '1', status: 'completed', updatedAt: '2026-12-20T00:00:00.000Z' })],
      [],
      TODAY,
      30,
    );
    expect(overview.completedInWindow).toBe(1);
  });
});

describe('habitConsistency', () => {
  function habit(overrides: Partial<Habit> = {}): Habit {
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
      ...overrides,
    };
  }

  function entry(date: string): HabitEntry {
    return { id: `e-${date}`, habitId: 'h1', date, completed: true, createdAt: '2026-12-01T00:00:00.000Z' };
  }

  it('measures completed ÷ applicable days for a daily habit', () => {
    // December has 31 days; habit starts Dec 1 → 31 applicable days.
    const result = habitConsistency([habit()], { h1: [entry('2026-12-05'), entry('2026-12-06'), entry('2027-01-01')] }, TODAY, 30);
    // 30-day window ending Dec 31: Dec 2..31 = 30 applicable days (windowStart Dec 2).
    expect(result[0].applicable).toBe(30);
    expect(result[0].completed).toBe(2);
    expect(result[0].percent).toBe(7);
  });

  it('counts only target weekdays for weekly habits', () => {
    // Weekly on Mon/Fri. Window Dec 2–31, 2026: Dec 2 is Wed. Mondays: 7,14,21,28; Fridays: 4,11,18,25 → 8 applicable.
    const result = habitConsistency(
      [habit({ frequency: 'weekly', targetDays: [1, 5] })],
      { h1: [entry('2026-12-04'), entry('2026-12-07'), entry('2026-12-08')] },
      TODAY,
      30,
    );
    expect(result[0].applicable).toBe(8);
    expect(result[0].completed).toBe(2);
    expect(result[0].percent).toBe(25);
  });

  it('never counts days after today or before the habit started', () => {
    const result = habitConsistency([habit({ startDate: '2026-12-25' })], { h1: [] }, TODAY, 30);
    // Applicable days: Dec 25..31 = 7.
    expect(result[0].applicable).toBe(7);
    expect(result[0].percent).toBe(0);
  });
});

describe('dailyCompletionSeries / activitySummary', () => {
  it('builds a daily series from completedAt only', () => {
    const series = dailyCompletionSeries(
      [
        task({ id: '1', status: 'completed', completedAt: '2026-12-31T10:00:00.000Z' }),
        task({ id: '2', status: 'todo' }),
      ],
      TODAY,
      7,
    );
    expect(series).toHaveLength(7);
    expect(series[6]).toEqual({ date: '2026-12-31', label: '12-31', count: 1 });
    expect(series[0].count).toBe(0);
  });

  it('summarizes activity by type inside the window only', () => {
    const summary = activitySummary(
      [
        { type: 'task_completed', createdAt: '2026-12-15T00:00:00.000Z' },
        { type: 'task_completed', createdAt: '2026-12-20T00:00:00.000Z' },
        { type: 'goal_created', createdAt: '2026-11-01T00:00:00.000Z' }, // outside window
      ],
      TODAY,
      30,
    );
    expect(summary).toEqual([{ type: 'task_completed', count: 2 }]);
  });
});

describe('habitConsistency — custom frequency (Phase 04 remainder)', () => {
  function customHabit(): Habit {
    return {
      id: 'h2',
      name: 'Gym',
      description: '',
      category: 'Health',
      frequency: 'custom',
      targetDays: [1, 3, 5],
      startDate: '2026-11-01',
      reminderPreference: false,
      active: true,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    };
  }

  function done(dates: string[]): HabitEntry[] {
    return dates.map((date) => ({ id: `e2-${date}`, habitId: 'h2', date, completed: true, createdAt: '2026-12-01T00:00:00.000Z' }));
  }

  it('counts only the custom days as applicable', () => {
    // Window Nov 28 – Dec 4, 2026: Mon/Wed/Fri = Nov 30, Dec 2, Dec 4 → 3.
    const result = habitConsistency([customHabit()], { h2: done(['2026-11-30', '2026-12-02']) }, '2026-12-04', 7);
    expect(result[0].applicable).toBe(3);
    expect(result[0].completed).toBe(2);
    expect(result[0].percent).toBe(67);
  });
});
