import { z } from 'zod';
import { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, TASK_STATUSES } from '@backend/constants/planner';

/** True for a real calendar date (rejects impossible dates like 2026-02-30). */
function isRealDateKey(value: string): boolean {
  if (value === '') return true;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
  );
}

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
  .or(z.literal(''))
  // L15: the regex alone accepts impossible dates (2026-02-30), which only
  // the backend used to reject (error toast). Catch them in the form first.
  .refine(isRealDateKey, 'Use a real calendar date');

/** A required date (no empty value): for fields the backend stores NOT NULL. */
const requiredDateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date')
  .refine(isRealDateKey, 'Use a real calendar date');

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
    // M2: manual progress (0-100) so a milestone-less goal's progress can
    // change in the UI. Goals with milestones derive progress from them and
    // the form leaves this field out of the update instead.
    progress: z.number().int('Progress must be a whole number').min(0, 'Progress cannot be below 0').max(100, 'Progress cannot be above 100'),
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
  recurrence: z.enum(['daily', 'weekly', 'monthly']).or(z.literal('')),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

export const quickTaskSchema = z.object({
  title: z.string().trim().min(1, 'Name the task').max(200, 'Keep the title under 200 characters'),
});

export type QuickTaskValues = z.infer<typeof quickTaskSchema>;

// ------------------------------------------------------------------
// Habits & routines — mirror the backend rules in
// backend/lib/validation.ts (same messages where the UI shows them).
// ------------------------------------------------------------------

/** M4: a weekly habit requires at least one target day. */
export const habitFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Name the habit').max(200, 'Keep the name under 200 characters'),
    description: z.string().trim().max(2000, 'Keep the description under 2000 characters'),
    category: z.string().trim().min(1, 'Choose a category').max(50, 'Keep the category under 50 characters'),
    frequency: z.enum(['daily', 'weekly']),
    targetDays: z.array(z.number().int().min(0).max(6)).max(7),
    startDate: requiredDateKey,
  })
  .refine((v) => v.frequency !== 'weekly' || v.targetDays.length > 0, {
    message: 'Select at least one target day for a weekly habit',
    path: ['targetDays'],
  });

export type HabitFormValues = z.infer<typeof habitFormSchema>;

/** M5: a routine requires at least one activity. */
export const routineFormSchema = z.object({
  name: z.string().trim().min(1, 'Name the routine').max(200, 'Keep the name under 200 characters'),
  description: z.string().trim().max(2000, 'Keep the description under 2000 characters'),
  activities: z
    .array(
      z.object({
        title: z.string().trim().min(1, 'Name the activity').max(200, 'Keep the name under 200 characters'),
        durationMinutes: z.number().int('Duration must be a whole number of minutes').min(0, 'Duration cannot be negative').max(1440, 'Duration cannot exceed 24 hours'),
      }),
    )
    .min(1, 'Add at least one activity')
    .max(100),
});

export type RoutineFormValues = z.infer<typeof routineFormSchema>;
