import { formatDistanceToNowStrict } from 'date-fns';
import type { Task } from '@/types/planner';

export function dueLabel(task: Task, today: string) {
  if (!task.dueDate) return null;
  const overdue = task.status !== 'completed' && task.dueDate < today;
  const label =
    task.dueDate === today
      ? 'Due today'
      : task.dueDate < today
        ? 'Overdue'
        : `Due ${formatDistanceToNowStrict(new Date(task.dueDate), { addSuffix: true })}`;
  return { label, overdue };
}

export function tasksByStatus(tasks: Task[]) {
  return {
    todo: tasks.filter((t) => t.status === 'todo'),
    in_progress: tasks.filter((t) => t.status === 'in_progress'),
    completed: tasks.filter((t) => t.status === 'completed'),
  };
}

export function overdueTasks(tasks: Task[], today: string) {
  return tasks.filter((t) => t.status !== 'completed' && t.dueDate !== null && t.dueDate < today);
}

export function todaysTasks(tasks: Task[], today: string) {
  return tasks.filter((t) => t.dueDate === today && t.status !== 'completed');
}

export function upcomingTasks(tasks: Task[], today: string) {
  return tasks.filter((t) => t.dueDate !== null && t.dueDate > today && t.status !== 'completed');
}