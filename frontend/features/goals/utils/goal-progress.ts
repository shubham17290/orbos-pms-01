import {
  computeGoalProgressValue,
  type GoalProgress,
  type GoalProgressSource,
} from '@backend/lib/goal-progress';
import type { Goal, Task } from '@backend/types/planner';

export type { GoalProgress, GoalProgressSource };

/**
 * UI wrapper over the one shared progress rule
 * (`backend/lib/goal-progress.ts`, also used by the server recalc): the
 * milestones-% -> linked-task-% -> manual definition lives there, so the
 * goals list, the goal detail page and the dashboard stats can no longer
 * drift apart. Only top-level tasks linked to the goal count as linked tasks.
 */
export function computeGoalProgress(goal: Goal, tasks: Task[]): GoalProgress {
  return computeGoalProgressValue({
    milestones: goal.milestones,
    linkedTasks: tasks.filter((t) => t.goalId === goal.id && t.parentTaskId === null),
    manualProgress: goal.manualProgress,
  });
}
