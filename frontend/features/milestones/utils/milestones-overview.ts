import type { Goal, Milestone } from '@backend/types/planner';

/**
 * Standalone Milestones overview (Phase 03 remainder): milestones live on
 * goals, so the page derives its data from the goals service — one source
 * of truth, no duplicated fetching logic.
 */

export interface MilestoneWithGoal extends Milestone {
  goalTitle: string;
  goalId: string;
  goalStatus: Goal['status'];
  goalCategory: Goal['category'];
}

/** Every milestone across the user's goals, annotated with its parent
 * goal (archived goals included — their milestones still exist). */
export function flattenMilestones(goals: Goal[]): MilestoneWithGoal[] {
  return goals.flatMap((goal) =>
    goal.milestones.map((milestone) => ({
      ...milestone,
      goalId: goal.id,
      goalTitle: goal.title,
      goalStatus: goal.status,
      goalCategory: goal.category,
    })),
  );
}

export interface MilestoneStats {
  total: number;
  pending: number;
  completed: number;
  /** Uncompleted with a due date before today. */
  overdue: number;
}

export function milestoneStats(milestones: MilestoneWithGoal[], today: string): MilestoneStats {
  const total = milestones.length;
  const completed = milestones.filter((m) => m.completed).length;
  const pending = milestones.filter((m) => !m.completed && !(m.dueDate !== null && m.dueDate < today)).length;
  const overdue = milestones.filter((m) => !m.completed && m.dueDate !== null && m.dueDate < today).length;
  return { total, pending, completed, overdue };
}

export type MilestoneFilter = 'all' | 'pending' | 'completed' | 'overdue';

export function filterMilestones(
  milestones: MilestoneWithGoal[],
  filter: MilestoneFilter,
  today: string,
): MilestoneWithGoal[] {
  switch (filter) {
    case 'completed':
      return milestones.filter((m) => m.completed);
    case 'overdue':
      return milestones.filter((m) => !m.completed && m.dueDate !== null && m.dueDate < today);
    case 'pending':
      return milestones.filter((m) => !m.completed && !(m.dueDate !== null && m.dueDate < today));
    default:
      return milestones;
  }
}

/** Sort: uncompleted first, then earliest due date (nulls last), then
 * position. Completed milestones sink to the bottom. */
export function sortMilestones(milestones: MilestoneWithGoal[]): MilestoneWithGoal[] {
  return [...milestones].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const aDue = a.dueDate ?? '9999-12-31';
    const bDue = b.dueDate ?? '9999-12-31';
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    return a.position - b.position;
  });
}
