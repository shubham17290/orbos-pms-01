import type { Habit, HabitEntry } from '@/types/planner';
import { store } from '@/services/store';

export interface HabitInput {
  name: string;
  description: string;
  category: string;
  frequency: 'daily' | 'weekly';
  targetDays: number[];
  startDate: string;
  reminderPreference: boolean;
}

export async function fetchHabits(): Promise<Habit[]> {
  return store.getHabits();
}

export async function fetchAllHabits(): Promise<Habit[]> {
  return store.getAllHabits();
}

export async function fetchHabit(id: string): Promise<Habit | null> {
  return store.getHabit(id);
}

export async function createHabit(input: HabitInput): Promise<Habit> {
  return store.createHabit({ ...input, active: true });
}

export async function updateHabit(id: string, patch: Partial<HabitInput> & { active?: boolean }): Promise<void> {
  store.updateHabit(id, patch);
}

export async function deleteHabit(id: string): Promise<void> {
  store.deleteHabit(id);
}

export async function fetchHabitEntries(habitId: string): Promise<HabitEntry[]> {
  return store.getHabitEntriesForHabit(habitId);
}

export async function toggleHabitEntry(habitId: string, date: string, completed: boolean): Promise<HabitEntry> {
  return store.setHabitEntry(habitId, date, completed);
}

export async function getHabitEntry(habitId: string, date: string): Promise<HabitEntry | null> {
  return store.getHabitEntry(habitId, date);
}

export async function computeStreak(habit: Habit, entries: HabitEntry[]): Promise<{ current: number; longest: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const completedDates = entries.filter((e) => e.completed).map((e) => e.date).sort();

  let current = 0;
  let cursor = new Date(today);
  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if (completedDates.includes(key)) {
      current += 1;
      cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
    } else {
      break;
    }
  }

  let longest = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const date of completedDates) {
    if (prevDate) {
      const prev = new Date(prevDate);
      const curr = new Date(date);
      const diffDays = (curr.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000);
      if (diffDays === 1) {
        run += 1;
      } else {
        longest = Math.max(longest, run);
        run = 1;
      }
    } else {
      run = 1;
    }
    prevDate = date;
  }
  longest = Math.max(longest, run);

  return { current, longest };
}
