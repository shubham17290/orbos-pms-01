import type { Goal, GoalCategory, GoalStatus, Milestone, Priority, Task, TaskStatus } from '../types/planner';

export interface MilestoneRow {
  id: string;
  goal_id: string;
  title: string;
  completed: boolean;
  due_date: string | null;
  position: number;
}

export interface GoalRow {
  id: string;
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  start_date: string | null;
  target_date: string | null;
  progress: number;
  created_at: string;
  updated_at: string;
  goal_milestones?: MilestoneRow[];
}

export interface TaskRow {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  due_date: string | null;
  due_time: string | null;
  goal_id: string | null;
  parent_task_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export function mapMilestone(row: MilestoneRow): Milestone {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    completed: row.completed,
    dueDate: row.due_date,
    position: row.position,
  };
}

export function mapGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    startDate: row.start_date,
    targetDate: row.target_date,
    progress: row.progress,
    milestones: (row.goal_milestones ?? []).map(mapMilestone).sort((a, b) => a.position - b.position),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    category: row.category,
    dueDate: row.due_date,
    dueTime: row.due_time ? row.due_time.slice(0, 5) : null,
    goalId: row.goal_id,
    parentTaskId: row.parent_task_id,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
