import type { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, TASK_STATUSES } from '@/lib/constants/planner';

export type GoalCategory = (typeof GOAL_CATEGORIES)[number]['value'];
export type GoalStatus = (typeof GOAL_STATUSES)[number]['value'];
export type Priority = (typeof PRIORITIES)[number]['value'];
export type TaskStatus = (typeof TASK_STATUSES)[number]['value'];

export interface Milestone {
  id: string;
  goalId: string;
  title: string;
  completed: boolean;
  dueDate: string | null;
  position: number;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  startDate: string | null;
  targetDate: string | null;
  progress: number;
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  dueDate: string | null;
  dueTime: string | null;
  goalId: string | null;
  parentTaskId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
