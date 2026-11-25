import { format } from 'date-fns';

/**
 * User date/time preferences, cached from the profile (see
 * `setDatePreferences`). The profile stores the user's chosen formats;
 * AppShell refreshes this cache after sign-in, and the settings page
 * updates it right after a successful save, so date rendering honors the
 * saved preferences without threading them through every caller.
 */
let dateFormatPreference = 'MMM d, yyyy';
let timeFormatPreference: '12' | '24' = '12';

export function setDatePreferences(prefs: { dateFormat?: string; timeFormat?: string }): void {
  if (prefs.dateFormat) dateFormatPreference = prefs.dateFormat;
  if (prefs.timeFormat) timeFormatPreference = prefs.timeFormat === '24' ? '24' : '12';
}

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function isOverdueDate(dueDate: string | null, today: string): boolean {
  return dueDate !== null && dueDate < today;
}

export function formatDateKey(dateKey: string, pattern?: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return format(new Date(year, month - 1, day), pattern ?? dateFormatPreference);
}

export function formatTimestamp(timestamp: string, pattern = 'MMM d, yyyy · h:mm a'): string {
  return format(new Date(timestamp), pattern);
}

export function formatTimeKey(timeKey: string): string {
  const [hours, minutes] = timeKey.split(':').map(Number);
  return format(new Date(2000, 0, 1, hours, minutes), timeFormatPreference === '24' ? 'HH:mm' : 'h:mm a');
}
