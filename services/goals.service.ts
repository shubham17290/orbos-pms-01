import type { Goal, GoalCategory, GoalStatus, Milestone, Priority } from '@/types/planner';
import { store } from '@/services/store';

export interface GoalInput {
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  startDate: string | null;
  targetDate: string | null;
}

export interface GoalPatch extends Partial<GoalInput> {
  progress?: number;
}

export async function fetchGoals(): Promise<Goal[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.getGoals();
}

export async function fetchGoal(id: string): Promise<Goal | null> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.getGoal(id);
}

export async function createGoal(input: GoalInput): Promise<Goal> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.createGoal(input);
}

export async function updateGoal(id: string, patch: GoalPatch): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.updateGoal(id, patch);
}

export async function deleteGoal(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.deleteGoal(id);
}

export async function createMilestone(input: {
  goalId: string;
  title: string;
  dueDate: string | null;
}): Promise<Milestone> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.createMilestone(input);
}

export async function updateMilestone(
  id: string,
  patch: { title?: string; dueDate?: string | null; completed?: boolean },
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.updateMilestone(id, patch);
}

export async function deleteMilestone(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.deleteMilestone(id);
}