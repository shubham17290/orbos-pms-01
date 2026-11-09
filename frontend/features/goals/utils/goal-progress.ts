import type { Goal, Task } from '@backend/types/planner';

export type GoalProgressSource = 'milestones' | 'tasks' | 'manual';

export interface GoalProgress {
  percent: number;
  source: GoalProgressSource;
  completed: number;
  total: number;
}

export function computeGoalProgress(goal: Goal, tasks: Task[]): GoalProgress {
  if (goal.milestones.length > 0) {
    const completed = goal.milestones.filter((m) => m.completed).length;
    return {
      percent: Math.round((completed / goal.milestones.length) * 100),
      source: 'milestones',
      completed,
      total: goal.milestones.length,
    };
  }

  const linked = tasks.filter((t) => t.goalId === goal.id && t.parentTaskId === null);
  if (linked.length > 0) {
    const completed = linked.filter((t) => t.status === 'completed').length;
    return {
      percent: Math.round((completed / linked.length) * 100),
      source: 'tasks',
      completed,
      total: linked.length,
    };
  }

  return { percent: goal.progress, source: 'manual', completed: 0, total: 0 };
}
