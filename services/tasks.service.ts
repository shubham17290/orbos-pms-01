import type { Priority, Task, TaskStatus } from '@/types/planner';
import { store } from '@/services/store';

export interface TaskInput {
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  dueDate: string | null;
  dueTime: string | null;
  goalId: string | null;
  parentTaskId?: string | null;
}

export type TaskPatch = Partial<TaskInput>;

export async function fetchTasks(): Promise<Task[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.getTasks();
}

export async function createTask(input: TaskInput): Promise<Task> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return store.createTask(input);
}

export async function updateTask(id: string, patch: TaskPatch): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.updateTask(id, patch);
}

export async function deleteTask(id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  store.deleteTask(id);
}