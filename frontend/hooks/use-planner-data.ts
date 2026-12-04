'use client';

import { useAsyncResource } from '@/hooks/use-async-resource';
import { fetchGoal, fetchGoals } from '@backend/services/goals.service';
import { fetchNotes } from '@backend/services/notes.service';
import { fetchEvents } from '@backend/services/events.service';
import { fetchTasks } from '@backend/services/tasks.service';
import type { CalendarEvent, Goal, Note, Task } from '@backend/types/planner';

// Re-exported so existing importers of `useAsyncResource` from this module
// keep working; the implementation lives in '@/hooks/use-async-resource'.
export { useAsyncResource } from '@/hooks/use-async-resource';
export type { AsyncResource } from '@/hooks/use-async-resource';

export function useGoals() {
  return useAsyncResource<Goal[]>('goals', fetchGoals);
}

export function useGoal(id: string) {
  return useAsyncResource<Goal | null>(`goal:${id}`, () => fetchGoal(id));
}

export function useTasks() {
  return useAsyncResource<Task[]>('tasks', fetchTasks);
}

export function useNotes() {
  return useAsyncResource<Note[]>('notes', fetchNotes);
}

export function useEvents() {
  return useAsyncResource<CalendarEvent[]>('calendar_events', () => fetchEvents());
}
