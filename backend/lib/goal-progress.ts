/**
 * The single definition of goal progress (M2), shared by the server
 * (`recalcGoalProgress` in goals.service.ts) and the UI
 * (`frontend/features/goals/utils/goal-progress.ts`, used by the goals list,
 * the goal detail page and the dashboard stats).
 *
 * Rule, in priority order:
 *   1. milestones-% when the goal has milestones,
 *   2. linked-task-% (top-level tasks linked to the goal) when it has linked
 *      tasks but no milestones,
 *   3. the stored manual progress otherwise.
 *
 * Do not re-implement this rule anywhere else: a second definition is how
 * the same goal ended up showing different percentages on different pages.
 * The frontend helper and the server recalc are both thin wrappers over
 * `computeGoalProgressValue`.
 */

export type GoalProgressSource = 'milestones' | 'tasks' | 'manual';

export interface GoalProgress {
  percent: number;
  source: GoalProgressSource;
  completed: number;
  total: number;
}

export interface GoalProgressInput {
  /** Milestones of the goal (only `completed` is read). */
  milestones: Array<{ completed: boolean }>;
  /** Top-level tasks linked to the goal (only `status` is read). */
  linkedTasks: Array<{ status: string }>;
  /** Stored manual progress, used only when neither of the above applies. */
  manualProgress: number;
}

export function computeGoalProgressValue(input: GoalProgressInput): GoalProgress {
  if (input.milestones.length > 0) {
    const completed = input.milestones.filter((m) => m.completed).length;
    return {
      percent: Math.round((completed / input.milestones.length) * 100),
      source: 'milestones',
      completed,
      total: input.milestones.length,
    };
  }

  if (input.linkedTasks.length > 0) {
    // Cancelled tasks are not part of the work remaining, so they are
    // excluded from BOTH the numerator and the denominator (a goal whose
    // tasks were all cancelled must not read 0% forever).
    const countedTasks = input.linkedTasks.filter((t) => t.status !== 'cancelled');
    const completed = countedTasks.filter((t) => t.status === 'completed').length;
    return {
      percent: countedTasks.length === 0 ? 0 : Math.round((completed / countedTasks.length) * 100),
      source: 'tasks',
      completed,
      total: countedTasks.length,
    };
  }

  return { percent: input.manualProgress, source: 'manual', completed: 0, total: 0 };
}
