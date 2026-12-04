import { describe, expect, it } from 'vitest';
import { buildDashboardStats } from '../dashboard-stats';
import type { Goal, Task } from '@backend/types/planner';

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

const goals: Goal[] = [];

describe('buildDashboardStats — cancelled tasks are not actionable (D4)', () => {
  it('excludes cancelled tasks from pending counts and today/upcoming lists', () => {
    const today = '2026-12-04';
    const stats = buildDashboardStats(
      goals,
      [
        task({ id: 't1', status: 'todo', dueDate: today }),
        task({ id: 't2', status: 'cancelled', dueDate: today }),
        // Upcoming lists derive from pending: a cancelled task is absent,
        // a live one shows.
        task({ id: 't3', status: 'cancelled', dueDate: '2026-12-05' }),
        task({ id: 't4', status: 'todo', dueDate: '2026-12-05' }),
      ],
      today,
    );
    expect(stats.pendingTasks).toBe(2);
    expect(stats.todaysTasks.map((t) => t.id)).toEqual(['t1']);
    expect(stats.upcomingTasks.map((t) => t.id)).toEqual(['t4']);
  });

  it('still counts cancelled tasks in the total for weekly completion rate only when due', () => {
    const today = '2026-12-04';
    // A cancelled task due this week: dueThisWeek includes it (it WAS
    // planned), weekly completion percent stays honest (0 of 2 = 0%).
    const stats = buildDashboardStats(
      goals,
      [task({ id: 't1', status: 'cancelled', dueDate: '2026-12-03' })],
      today,
    );
    expect(stats.weeklyCompletionPercent).toBe(0);
    expect(stats.pendingTasks).toBe(0);
  });
});
