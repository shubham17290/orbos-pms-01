import type { Habit, HabitEntry } from '../types/planner';

export interface StreakResult {
  current: number;
  longest: number;
}

function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/**
 * Frequency-aware streaks, computed from the habit's expected days.
 *
 * - Daily habits expect every day from `startDate` through today.
 * - Weekly AND custom habits expect only their `targetDays` (weekday
 *   indices, 0 = Sunday) — custom frequency is the same mechanism, so
 *   streaks handle it correctly by construction.
 *   A habit with no target days falls back to every day.
 * - Entries before `startDate` or after today never count.
 * - `current` tolerates today being uncompleted so far: the streak counts back
 *   from the most recent expected day that is done (or from yesterday's
 *   expected day when today is expected but not yet done).
 */
export function calculateStreak(
  habit: Habit,
  entries: HabitEntry[],
  today: string = formatDateKey(new Date()),
): StreakResult {
  const start = parseDateKey(habit.startDate);
  const end = parseDateKey(today);
  const completed = new Set(entries.filter((e) => e.completed).map((e) => e.date));
  const targetDays =
    (habit.frequency === 'weekly' || habit.frequency === 'custom') && habit.targetDays.length > 0
      ? new Set(habit.targetDays)
      : null;

  const expected: string[] = [];
  for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) {
    if (targetDays === null || targetDays.has(cursor.getDay())) {
      expected.push(formatDateKey(cursor));
    }
  }
  if (expected.length === 0) return { current: 0, longest: 0 };

  let longest = 0;
  let run = 0;
  for (const key of expected) {
    if (completed.has(key)) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  let current = 0;
  let index = expected.length - 1;
  if (expected[index] === today && !completed.has(today)) index -= 1;
  while (index >= 0 && completed.has(expected[index])) {
    current += 1;
    index -= 1;
  }

  return { current, longest };
}
