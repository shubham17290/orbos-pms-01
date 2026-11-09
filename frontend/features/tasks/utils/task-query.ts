import { addDays } from 'date-fns';
import { formatDateKey, formatTimeKey, toDateKey } from '@/lib/dates';
import type { Priority, Task } from '@backend/types/planner';

export type TaskView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
export type TaskSort = 'due' | 'priority' | 'newest' | 'title';

export const TASK_VIEWS: { value: TaskView; label: string }[] = [
  { value: 'all', label: 'All Tasks' },
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'completed', label: 'Completed' },
];

export const TASK_SORTS: { value: TaskSort; label: string }[] = [
  { value: 'due', label: 'Due date' },
  { value: 'priority', label: 'Priority' },
  { value: 'newest', label: 'Newest first' },
  { value: 'title', label: 'Title A to Z' },
];

const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export function filterTasksByView(tasks: Task[], view: TaskView, today: string): Task[] {
  switch (view) {
    case 'today':
      return tasks.filter((t) => t.dueDate === today && t.status !== 'completed');
    case 'upcoming':
      return tasks.filter((t) => t.dueDate !== null && t.dueDate > today && t.status !== 'completed');
    case 'overdue':
      return tasks.filter((t) => t.dueDate !== null && t.dueDate < today && t.status !== 'completed');
    case 'completed':
      return tasks.filter((t) => t.status === 'completed');
    case 'all':
      return tasks;
  }
}

export function sortTasks(tasks: Task[], sort: TaskSort): Task[] {
  const sorted = [...tasks];
  switch (sort) {
    case 'due':
      return sorted.sort((a, b) => {
        if (a.dueDate === b.dueDate) return (a.dueTime ?? '').localeCompare(b.dueTime ?? '');
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
    case 'priority':
      return sorted.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
    case 'newest':
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case 'title':
      return sorted.sort((a, b) => a.title.localeCompare(b.title));
  }
}

export function dueLabel(task: Task, today: string): { label: string; overdue: boolean } | null {
  if (!task.dueDate) return null;
  const tomorrow = toDateKey(addDays(new Date(), 1));
  const day =
    task.dueDate === today ? 'Today' : task.dueDate === tomorrow ? 'Tomorrow' : formatDateKey(task.dueDate, 'MMM d');
  const label = task.dueTime ? `${day}, ${formatTimeKey(task.dueTime)}` : day;
  return { label, overdue: task.dueDate < today };
}

export function matchesTaskSearch(task: Task, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [task.title, task.description, task.category].some((field) => field.toLowerCase().includes(needle));
}
