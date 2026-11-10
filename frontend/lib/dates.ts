import { format } from 'date-fns';

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function isOverdueDate(dueDate: string | null, today: string): boolean {
  return dueDate !== null && dueDate < today;
}

export function formatDateKey(dateKey: string, pattern = 'MMM d, yyyy'): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return format(new Date(year, month - 1, day), pattern);
}

export function formatTimestamp(timestamp: string, pattern = 'MMM d, yyyy · h:mm a'): string {
  return format(new Date(timestamp), pattern);
}

export function formatTimeKey(timeKey: string): string {
  const [hours, minutes] = timeKey.split(':').map(Number);
  return format(new Date(2000, 0, 1, hours, minutes), 'h:mm a');
}
