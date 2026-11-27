'use client';

import { useAsyncResource } from '@/hooks/use-async-resource';
import { fetchGoal, fetchGoals } from '@backend/services/goals.service';
import { fetchTasks } from '@backend/services/tasks.service';
import type { Goal, Task } from '@backend/types/planner';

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
