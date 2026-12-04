import { addDays, startOfMonth, startOfWeek, isSameMonth, format } from 'date-fns';

/**
 * Layout helpers for the planner views (Phase 05 remainder). Pure
 * functions so the month grid and the day timeline can be tested without
 * React. The planner distinguishes SCHEDULED TIME (calendar events, fixed
 * commitments) from TASK DEADLINES (things due) — spec Module 10 — so the
 * day timeline keeps the two in separate, labelled sections.
 */

/** Six-week month grid (a stable 6×7 layout, like most calendars):
 * leading days from the previous month are included so every week has
 * seven cells. Returns ISO date keys (`yyyy-MM-dd`). */
export function buildMonthGrid(monthDate: Date, weekStartsOn: 0 | 1): string[][] {
  const first = startOfMonth(monthDate);
  const gridStart = startOfWeek(first, { weekStartsOn });
  const weeks: string[][] = [];
  for (let week = 0; week < 6; week += 1) {
    const days: string[] = [];
    for (let day = 0; day < 7; day += 1) {
      days.push(format(addDays(gridStart, week * 7 + day), 'yyyy-MM-dd'));
    }
    weeks.push(days);
  }
  return weeks;
}

/** True when a grid cell belongs to the rendered month (leading/trailing
 * days from neighbouring months are dimmed). */
export function isInMonth(dateKey: string, monthDate: Date): boolean {
  return isSameMonth(new Date(dateKey), monthDate);
}

export interface TimelineEntry {
  kind: 'event' | 'task';
  id: string;
  title: string;
  /** Event: fixed clock time ("9:00 AM – 10:00 AM"). All-day events say
   * "All day". Task with a time: its deadline time. */
  timeLabel: string | null;
  /** Extra context: event category, task priority/goal. */
  meta: string;
  completed: boolean;
}

/** Sort key: all-day events and untimed entries last, timed entries first
 * by clock time (timeline reads top-to-bottom through the day). */
export function timelineSortKey(entry: TimelineEntry, dateKey: string): string {
  if (entry.kind === 'event') {
    return entry.timeLabel === null || entry.timeLabel.startsWith('All day') ? '9999' : '0';
  }
  return entry.timeLabel === null ? '9999' : '1';
}

export function sortTimeline(entries: TimelineEntry[], dateKey: string): TimelineEntry[] {
  return [...entries].sort((a, b) => {
    const groupA = timelineSortKey(a, dateKey);
    const groupB = timelineSortKey(b, dateKey);
    if (groupA !== groupB) return groupA.localeCompare(groupB);
    // Within a group keep a stable, predictable order.
    return a.title.localeCompare(b.title);
  });
}
