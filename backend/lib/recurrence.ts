/**
 * Recurrence rules for tasks (Phase 03 remainder, spec Module 5).
 * Pure date math so the spawn logic is unit-testable without a database.
 *
 * Rules advance a task's due date:
 * - daily:   +1 day
 * - weekly:  +7 days
 * - monthly: +1 month, clamped to the last valid day (Jan 31 → Feb 28)
 */

export type RecurrenceRule = 'daily' | 'weekly' | 'monthly';

function parseDateKey(key: string): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  if (!year || !month || !day) throw new Error(`Invalid date key: ${key}`);
  return { year, month, day };
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function advanceDate(dateKey: string, rule: RecurrenceRule): string {
  const { year, month, day } = parseDateKey(dateKey);
  if (rule === 'daily') {
    const next = new Date(Date.UTC(year, month - 1, day + 1));
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
  }
  if (rule === 'weekly') {
    const next = new Date(Date.UTC(year, month - 1, day + 7));
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
  }
  // monthly: clamp to the month's last day (Jan 31 → Feb 28, not Mar 3).
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const clampedDay = Math.min(day, daysInMonth(nextYear, nextMonth));
  return formatDateKey(nextYear, nextMonth, clampedDay);
}

/** True when completing this task should spawn a next occurrence. */
export function shouldSpawnNext(recurrence: string | null | undefined): recurrence is RecurrenceRule {
  return recurrence === 'daily' || recurrence === 'weekly' || recurrence === 'monthly';
}
