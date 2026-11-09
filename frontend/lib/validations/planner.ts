import { z } from 'zod';
import { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, TASK_STATUSES } from '@backend/constants/planner';

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
  .or(z.literal(''));

const categoryValues = GOAL_CATEGORIES.map((c) => c.value) as [string, ...string[]];
const priorityValues = PRIORITIES.map((p) => p.value) as [string, ...string[]];
const statusValues = TASK_STATUSES.map((s) => s.value) as [string, ...string[]];
const goalStatusValues = GOAL_STATUSES.map((s) => s.value) as [string, ...string[]];

export const goalFormSchema = z
  .object({
    title: z.string().trim().min(1, 'Give your goal a title').max(200, 'Keep the title under 200 characters'),
    description: z.string().trim().max(2000, 'Keep the description under 2000 characters'),
    category: z.enum(categoryValues, { required_error: 'Choose a category' }),
    priority: z.enum(priorityValues),
    status: z.enum(goalStatusValues),
    startDate: dateKey,
    targetDate: dateKey,
  })
  .refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, {
    message: 'Target date cannot be before the start date',
    path: ['targetDate'],
  });

export type GoalFormValues = z.infer<typeof goalFormSchema>;

export const milestoneFormSchema = z.object({
  title: z.string().trim().min(1, 'Name the milestone').max(200, 'Keep the name under 200 characters'),
  dueDate: dateKey,
});

export type MilestoneFormValues = z.infer<typeof milestoneFormSchema>;

export const taskFormSchema = z.object({
  title: z.string().trim().min(1, 'Give your task a title').max(200, 'Keep the title under 200 characters'),
  description: z.string().trim().max(2000, 'Keep the description under 2000 characters'),
  status: z.enum(statusValues),
  priority: z.enum(priorityValues),
  category: z.string().trim().min(1, 'Choose a category').max(50, 'Keep the category under 50 characters'),
  dueDate: dateKey,
  dueTime: z
    .string()
    .regex(/^(\d{2}:\d{2})?$/, 'Use a valid time')
    .or(z.literal('')),
  goalId: z.string(),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export const subtaskFormSchema = z.object({
  title: z.string().trim().min(1, 'Name the subtask').max(200, 'Keep the name under 200 characters'),
});

export const quickTaskSchema = z.object({
  title: z.string().trim().min(1, 'Name the task').max(200, 'Keep the title under 200 characters'),
});

export type QuickTaskValues = z.infer<typeof quickTaskSchema>;
