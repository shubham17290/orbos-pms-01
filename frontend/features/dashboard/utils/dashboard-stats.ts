import { format, subDays } from 'date-fns';
import { computeGoalProgress, type GoalProgress } from '@/features/goals/utils/goal-progress';
import { toDateKey } from '@/lib/dates';
import type { Goal, Task } from '@backend/types/planner';

export interface DailyCompletion {
  date: string;
  label: string;
  completed: number;
}

export interface DashboardStats {
  activeGoals: number;
  pendingTasks: number;
  completedTasks: number;
  weeklyCompletionPercent: number;
  weeklyCompletedCount: number;
  dailyCompletions: DailyCompletion[];
  todaysTasks: Task[];
  upcomingTasks: Task[];
  activeGoalProgress: { goal: Goal; progress: GoalProgress }[];
}

export function buildDashboardStats(goals: Goal[], tasks: Task[], today: string): DashboardStats {
  const topLevel = tasks.filter((t) => t.parentTaskId === null);
  // Cancelled tasks are not actionable: they are neither pending nor overdue.
  const pending = topLevel.filter((t) => t.status !== 'completed' && t.status !== 'cancelled');
  const completed = topLevel.filter((t) => t.status === 'completed');

  const now = new Date();
  const weekStart = toDateKey(subDays(now, 6));
  const dailyCompletions: DailyCompletion[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = subDays(now, offset);
    const date = toDateKey(day);
    dailyCompletions.push({
      date,
      label: format(day, 'EEE'),
      completed: completed.filter((t) => t.completedAt && toDateKey(new Date(t.completedAt)) === date).length,
    });
  }

  const weeklyCompletedCount = dailyCompletions.reduce((sum, day) => sum + day.completed, 0);
  const dueThisWeek = topLevel.filter((t) => t.dueDate !== null && t.dueDate >= weekStart && t.dueDate <= today);
  const completedDueThisWeek = dueThisWeek.filter((t) => t.status === 'completed').length;
  const weeklyCompletionPercent =
    dueThisWeek.length === 0 ? 0 : Math.round((completedDueThisWeek / dueThisWeek.length) * 100);

  const activeGoals = goals.filter((g) => g.status === 'active');

  return {
    activeGoals: activeGoals.length,
    pendingTasks: pending.length,
    completedTasks: completed.filter((t) => t.completedAt && toDateKey(new Date(t.completedAt)) === today).length,
    weeklyCompletionPercent,
    weeklyCompletedCount,
    dailyCompletions,
    todaysTasks: pending
      .filter((t) => t.dueDate === today)
      .sort((a, b) => (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99')),
    upcomingTasks: pending
      .filter((t) => t.dueDate !== null && t.dueDate > today)
      .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    activeGoalProgress: activeGoals.map((goal) => ({ goal, progress: computeGoalProgress(goal, tasks) })),
  };
}
