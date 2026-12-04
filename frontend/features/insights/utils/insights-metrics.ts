import { subDays } from 'date-fns';
import { toDateKey } from '@/lib/dates';
import { computeGoalProgress } from '@/features/goals/utils/goal-progress';
import type { Goal, Habit, HabitEntry, Task } from '@backend/types/planner';

/* Every metric below has a written definition (spec Module 10: "Every
 * metric should have a clearly defined calculation", "Never generate fake
 * productivity scores"). All inputs come from the user's own records —
 * nothing is estimated or invented. */

export interface TaskCompletionStats {
  /** Definition: tasks whose `completedAt` falls inside the window. */
  completedInWindow: number;
  /** Definition: tasks currently open (todo/in_progress); cancelled tasks
   * are excluded because they are not pending work. */
  openNow: number;
  /** Definition: completedInWindow ÷ (completedInWindow + openNow),
   * as 0-100. Measures "of the work I have on record, how much is done".
   * 0 when there is no work on record. */
  completionRate: number;
}

/** Task metrics for a window ending today (inclusive), in days. */
export function taskCompletionStats(tasks: Task[], today: string, windowDays: number): TaskCompletionStats {
  const windowStartKey = toDateKey(subDays(new Date(`${today}T00:00:00`), windowDays - 1));
  const topLevel = tasks.filter((t) => t.parentTaskId === null);
  const completedInWindow = topLevel.filter(
    (t) => t.completedAt && toDateKey(new Date(t.completedAt)) >= windowStartKey && toDateKey(new Date(t.completedAt)) <= today,
  ).length;
  const openNow = topLevel.filter((t) => t.status === 'todo' || t.status === 'in_progress').length;
  const total = completedInWindow + openNow;
  return {
    completedInWindow,
    openNow,
    completionRate: total === 0 ? 0 : Math.round((completedInWindow / total) * 100),
  };
}

export interface OverdueStats {
  /** Definition: open tasks (todo/in_progress — cancelled excluded) whose
   * due date is before today. Subtasks are excluded (parent tracks them). */
  count: number;
  titles: string[];
}

export function overdueStats(tasks: Task[], today: string): OverdueStats {
  const overdue = tasks.filter(
    (t) =>
      t.parentTaskId === null &&
      (t.status === 'todo' || t.status === 'in_progress') &&
      t.dueDate !== null &&
      t.dueDate < today,
  );
  return { count: overdue.length, titles: overdue.slice(0, 5).map((t) => t.title) };
}

export interface GoalOverview {
  byStatus: Record<string, number>;
  /** Definition: average derived progress (shared rule: milestones-% →
   * linked-task-% → manual) across goals that are not completed/cancelled/
   * archived, as 0-100. 0 when no such goals exist. */
  averageActiveProgress: number;
  /** Definition: goals whose derived progress reached 100 in the window
   * (approximated from updatedAt — goal completion stamps it). */
  completedInWindow: number;
}

export function goalOverview(goals: Goal[], tasks: Task[], today: string, windowDays: number): GoalOverview {
  const byStatus: Record<string, number> = {};
  let activeSum = 0;
  let activeCount = 0;
  for (const goal of goals) {
    byStatus[goal.status] = (byStatus[goal.status] ?? 0) + 1;
    if (goal.status !== 'completed' && goal.status !== 'cancelled' && goal.status !== 'archived') {
      activeSum += computeGoalProgress(goal, tasks).percent;
      activeCount += 1;
    }
  }
  const windowStartKey = toDateKey(subDays(new Date(`${today}T00:00:00`), windowDays - 1));
  const completedInWindow = goals.filter(
    (g) => g.status === 'completed' && toDateKey(new Date(g.updatedAt)) >= windowStartKey && toDateKey(new Date(g.updatedAt)) <= today,
  ).length;
  return {
    byStatus,
    averageActiveProgress: activeCount === 0 ? 0 : Math.round(activeSum / activeCount),
    completedInWindow,
  };
}

export interface HabitConsistency {
  habitId: string;
  habitName: string;
  /** Definition: completed check-ins ÷ applicable days in the window.
   * A day is applicable when the habit was active (startDate <= day) and
   * the frequency applies (daily: every day; weekly/custom: only targetDays).
   * Days after today are never counted. 0 when no applicable days. */
  percent: number;
  completed: number;
  applicable: number;
}

export function habitConsistency(
  habits: Habit[],
  entriesByHabit: Record<string, HabitEntry[]>,
  today: string,
  windowDays: number,
): HabitConsistency[] {
  const windowStart = new Date(`${today}T00:00:00`);
  windowStart.setDate(windowStart.getDate() - (windowDays - 1));
  return habits.map((habit) => {
    const completedSet = new Set(
      (entriesByHabit[habit.id] ?? []).filter((e) => e.completed).map((e) => e.date),
    );
    let applicable = 0;
    let completed = 0;
    for (let i = 0; i < windowDays; i += 1) {
      const day = new Date(windowStart);
      day.setDate(day.getDate() + i);
      const key = toDateKey(day);
      if (key > today) break;
      if (new Date(habit.startDate) > new Date(`${key}T00:00:00`)) continue;
      if (!habit.active) continue;
      if ((habit.frequency === 'weekly' || habit.frequency === 'custom') && !habit.targetDays.includes(day.getDay())) continue;
      applicable += 1;
      if (completedSet.has(key)) completed += 1;
    }
    return {
      habitId: habit.id,
      habitName: habit.name,
      percent: applicable === 0 ? 0 : Math.round((completed / applicable) * 100),
      completed,
      applicable,
    };
  });
}

export interface DailyCount {
  date: string;
  label: string;
  count: number;
}

/** Daily series of task completions (by completedAt) for the window —
 * the honest basis for trend charts. */
export function dailyCompletionSeries(tasks: Task[], today: string, windowDays: number): DailyCount[] {
  const topLevel = tasks.filter((t) => t.parentTaskId === null && t.completedAt);
  const series: DailyCount[] = [];
  for (let i = windowDays - 1; i >= 0; i -= 1) {
    const day = subDays(new Date(`${today}T00:00:00`), i);
    const key = toDateKey(day);
    series.push({
      date: key,
      label: key.slice(5),
      count: topLevel.filter((t) => toDateKey(new Date(t.completedAt as string)) === key).length,
    });
  }
  return series;
}

export interface ActivitySummary {
  type: string;
  count: number;
}

/** Counts of recorded activity-log entries by type inside the window —
 * straight from the activity history (real records only). */
export function activitySummary(
  activities: Array<{ type: string; createdAt: string }>,
  today: string,
  windowDays: number,
): ActivitySummary[] {
  const windowStartKey = toDateKey(subDays(new Date(`${today}T00:00:00`), windowDays - 1));
  const counts = new Map<string, number>();
  for (const entry of activities) {
    const dayKey = toDateKey(new Date(entry.createdAt));
    if (dayKey < windowStartKey || dayKey > today) continue;
    counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);
}
