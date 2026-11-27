import { addDays } from 'date-fns';
import { formatDateKey, formatTimeKey, toDateKey } from '@/lib/dates';
import type { Task } from '@backend/types/planner';

export function dueLabel(task: Task, today: string): { label: string; overdue: boolean } | null {
  if (!task.dueDate) return null;
  const tomorrow = toDateKey(addDays(new Date(), 1));
  const day =
    task.dueDate === today ? 'Today' : task.dueDate === tomorrow ? 'Tomorrow' : formatDateKey(task.dueDate, 'MMM d');
  const label = task.dueTime ? `${day}, ${formatTimeKey(task.dueTime)}` : day;
  return { label, overdue: task.dueDate < today };
}
