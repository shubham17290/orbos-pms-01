import { describe, expect, it } from 'vitest';
import { computeGoalProgress } from '@/features/goals/utils/goal-progress';
import type { Goal, Task } from '@backend/types/planner';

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

function taskFixture(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Do lesson 1',
    description: '',
    status: 'completed',
    priority: 'medium',
    category: 'Study',
    dueDate: null,
    dueTime: null,
    goalId: 'goal-1',
    parentTaskId: null,
    completedAt: '2026-11-22T00:00:00.000Z',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

describe('computeGoalProgress — one shared rule (M2)', () => {
  it('uses milestones-% when the goal has milestones', () => {
    const goal = goalFixture({
      manualProgress: 20,
      milestones: [
        {
          id: 'm1',
          goalId: 'goal-1',
          title: 'A1',
          completed: true,
          dueDate: null,
          position: 1,
        },
        {
          id: 'm2',
          goalId: 'goal-1',
          title: 'A2',
          completed: false,
          dueDate: null,
          position: 2,
        },
      ],
    });
    // Linked tasks are all done (100%) — milestones must still win at 50%.
    const tasks = [taskFixture({ id: 't1' }), taskFixture({ id: 't2', status: 'completed' })];
    const progress = computeGoalProgress(goal, tasks);
    expect(progress).toEqual({ percent: 50, source: 'milestones', completed: 1, total: 2 });
  });

  it('falls back to linked-task-% with no milestones, counting top-level tasks only', () => {
    const goal = goalFixture({ manualProgress: 20 });
    const tasks = [
      taskFixture({ id: 't1', status: 'completed' }),
      taskFixture({ id: 't2', status: 'todo' }),
      // A completed subtask of t1 — must not count (else it would be 67%).
      taskFixture({ id: 't3', status: 'completed', parentTaskId: 't1' }),
      // A task linked to another goal — must not count.
      taskFixture({ id: 't4', status: 'completed', goalId: 'goal-2' }),
    ];
    const progress = computeGoalProgress(goal, tasks);
    expect(progress).toEqual({ percent: 50, source: 'tasks', completed: 1, total: 2 });
  });

  it('falls back to the stored manual progress with neither milestones nor linked tasks', () => {
    const goal = goalFixture({ manualProgress: 20 });
    expect(computeGoalProgress(goal, [])).toEqual({
      percent: 20,
      source: 'manual',
      completed: 0,
      total: 0,
    });
    expect(computeGoalProgress(goal, [taskFixture({ goalId: 'goal-2' })]).source).toBe('manual');
  });

  it('excludes cancelled tasks from linked-task-% (D4 taxonomy)', () => {
    const cancelledTask = (id: string): Task =>
      taskFixture({ id, status: 'cancelled' });
    const goal = goalFixture({ milestones: [] });
    const result = computeGoalProgress(goal, [
      taskFixture({ id: 't1', status: 'completed' }),
      cancelledTask('t2'),
      cancelledTask('t3'),
    ]);
    expect(result).toEqual({ percent: 100, source: 'tasks', completed: 1, total: 1 });
  });
});