import type { Routine, RoutineActivity } from '@/types/planner';
import { store } from '@/services/store';

export interface RoutineActivityInput {
  title: string;
  durationMinutes: number;
}

export interface RoutineInput {
  name: string;
  description: string;
  active: boolean;
  activities?: RoutineActivityInput[];
}

export type RoutinePatch = Partial<RoutineInput> & { active?: boolean };

export async function fetchRoutines(): Promise<Routine[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.getRoutines();
}

export async function fetchRoutine(id: string): Promise<Routine | null> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.getRoutine(id);
}

export async function createRoutine(input: RoutineInput): Promise<Routine> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  const routine = store.createRoutine({ name: input.name, description: input.description, active: input.active });
  for (const activity of input.activities ?? []) {
    store.addRoutineActivity({ routineId: routine.id, title: activity.title, durationMinutes: activity.durationMinutes });
  }
  return store.getRoutine(routine.id) ?? routine;
}

export async function updateRoutine(id: string, patch: RoutinePatch): Promise<void> {
  const { activities, ...routinePatch } = patch;
  store.updateRoutine(id, routinePatch as Partial<import('@/types/planner').Routine>);
}

export async function deleteRoutine(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.deleteRoutine(id);
}

export async function addRoutineActivity(input: { routineId: string; title: string; durationMinutes: number }): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.addRoutineActivity(input);
}

export async function updateRoutineActivity(id: string, patch: Partial<RoutineActivity>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.updateRoutineActivity(id, patch);
}

export async function deleteRoutineActivity(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.deleteRoutineActivity(id);
}

export async function reorderRoutineActivities(routineId: string, orderedIds: string[]): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.reorderRoutineActivities(routineId, orderedIds);
}

export async function logRoutineCompletion(routineId: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.addActivity({
    type: 'routine_completed',
    entityType: 'routine',
    entityId: routineId,
    title: 'Completed a routine',
    description: null,
  });
}