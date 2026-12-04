/**
 * Zod validation for every service input. Limits mirror the database CHECK
 * constraints (see backend/supabase/migrations) and the frontend form
 * schemas (frontend/lib/validations/planner.ts) so invalid data is rejected
 * with a readable error before it ever reaches Supabase.
 */
import { z } from 'zod';
import { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, TASK_STATUSES } from '../constants/planner';
import type {
  ActivityType,
  GoalCategory,
  GoalStatus,
  HabitFrequency,
  Priority,
  RecurrenceRule,
  TaskStatus,
} from '../types/planner';
import { ValidationError } from './errors';

/* ------------------------------------------------------------------ */
/* Shared primitives                                                  */
/* ------------------------------------------------------------------ */

const goalCategoryValues = GOAL_CATEGORIES.map((c) => c.value) as [GoalCategory, ...GoalCategory[]];
const goalStatusValues = GOAL_STATUSES.map((s) => s.value) as [GoalStatus, ...GoalStatus[]];
const priorityValues = PRIORITIES.map((p) => p.value) as [Priority, ...Priority[]];
const taskStatusValues = TASK_STATUSES.map((s) => s.value) as [TaskStatus, ...TaskStatus[]];
const activityTypeValues = [
  'goal_created',
  'goal_completed',
  'task_created',
  'task_completed',
  'habit_completed',
  'routine_completed',
] as [ActivityType, ...ActivityType[]];
const activityEntityValues = ['goal', 'task', 'habit', 'routine'] as [
  'goal',
  'task',
  'habit',
  'routine',
];

function isRealDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
  );
}

export const uuidSchema = z.string().uuid('Use a valid id');
export const nullableUuidSchema = uuidSchema.nullable();
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-01-31')
  .refine(isRealDate, 'Use a real calendar date');
export const nullableDateSchema = dateSchema.nullable();
export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time like 09:30');
export const nullableTimeSchema = timeSchema.nullable();

export const titleSchema = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(200, 'Keep the title under 200 characters');
export const descriptionSchema = z
  .string()
  .trim()
  .max(2000, 'Keep the description under 2000 characters');
export const categorySchema = z
  .string()
  .trim()
  .min(1, 'Category is required')
  .max(50, 'Keep the category under 50 characters');

/** A goal's target date must not be before its start date. */
export function assertTargetOnOrAfterStart(
  startDate: string | null,
  targetDate: string | null,
): void {
  if (startDate && targetDate && targetDate < startDate) {
    throw new ValidationError('Target date cannot be before the start date.', [
      'targetDate: Target date cannot be before the start date',
    ]);
  }
}

/* ------------------------------------------------------------------ */
/* Tasks                                                              */
/* ------------------------------------------------------------------ */

export const taskInputSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  status: z.enum(taskStatusValues),
  priority: z.enum(priorityValues),
  category: categorySchema,
  dueDate: nullableDateSchema,
  dueTime: nullableTimeSchema,
  goalId: nullableUuidSchema,
  parentTaskId: nullableUuidSchema.optional(),
  recurrence: z.enum(['daily', 'weekly', 'monthly'] as [RecurrenceRule, ...RecurrenceRule[]]).nullable().optional(),
});

export const taskPatchSchema = z.object({
  title: titleSchema.optional(),
  description: descriptionSchema.optional(),
  status: z.enum(taskStatusValues).optional(),
  priority: z.enum(priorityValues).optional(),
  category: categorySchema.optional(),
  dueDate: nullableDateSchema.optional(),
  dueTime: nullableTimeSchema.optional(),
  goalId: nullableUuidSchema.optional(),
  parentTaskId: nullableUuidSchema.optional(),
  recurrence: z.enum(['daily', 'weekly', 'monthly'] as [RecurrenceRule, ...RecurrenceRule[]]).nullable().optional(),
});

/* ------------------------------------------------------------------ */
/* Goals & milestones                                                 */
/* ------------------------------------------------------------------ */

export const goalInputSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    category: z.enum(goalCategoryValues),
    priority: z.enum(priorityValues),
    status: z.enum(goalStatusValues),
    startDate: nullableDateSchema,
    targetDate: nullableDateSchema,
    // M2: the goal form carries a manual progress field (0-100) so a
    // milestone-less goal's progress can be set in the UI; new goals start
    // at 0 when it is omitted.
    progress: z.number().int('Progress must be a whole number').min(0).max(100).optional(),
  })
  .refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, {
    message: 'Target date cannot be before the start date',
    path: ['targetDate'],
  });

export const goalPatchSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    category: z.enum(goalCategoryValues).optional(),
    priority: z.enum(priorityValues).optional(),
    status: z.enum(goalStatusValues).optional(),
    startDate: nullableDateSchema.optional(),
    targetDate: nullableDateSchema.optional(),
    progress: z.number().int('Progress must be a whole number').min(0).max(100).optional(),
  })
  .refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, {
    message: 'Target date cannot be before the start date',
    path: ['targetDate'],
  });

export const milestoneInputSchema = z.object({
  goalId: uuidSchema,
  title: titleSchema,
  dueDate: nullableDateSchema,
});

export const milestonePatchSchema = z.object({
  title: titleSchema.optional(),
  dueDate: nullableDateSchema.optional(),
  completed: z.boolean().optional(),
});

/* ------------------------------------------------------------------ */
/* Habits                                                             */
/* ------------------------------------------------------------------ */

export const habitFrequencySchema = z.enum(['daily', 'weekly', 'custom'] as [HabitFrequency, ...HabitFrequency[]]);

export const habitInputSchema = z
  .object({
    name: titleSchema,
    description: descriptionSchema,
    category: categorySchema,
    frequency: habitFrequencySchema,
    targetDays: z.array(z.number().int().min(0).max(6)).max(7),
    startDate: dateSchema,
    reminderPreference: z.boolean(),
  })
  // M4: a weekly or custom habit with no target days can never be checked
  // off (isApplicable is `targetDays.includes(today)`), so require >= 1 day.
  .refine((v) => (v.frequency !== 'weekly' && v.frequency !== 'custom') || v.targetDays.length > 0, {
    message: 'Choose at least one target day for a weekly or custom habit',
    path: ['targetDays'],
  });

export const habitPatchSchema = z
  .object({
    name: titleSchema.optional(),
    description: descriptionSchema.optional(),
    category: categorySchema.optional(),
    frequency: habitFrequencySchema.optional(),
    targetDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    startDate: dateSchema.optional(),
    reminderPreference: z.boolean().optional(),
    active: z.boolean().optional(),
  })
  // Same M4 rule for the fields the patch itself sets; the mixed cases
  // (e.g. clearing targetDays on an already-weekly habit) are caught by the
  // effective-state check in updateHabit, which knows the stored row.
  .refine(
    (v) => !((v.frequency === 'weekly' || v.frequency === 'custom') && v.targetDays !== undefined && v.targetDays.length === 0),
    {
      message: 'Choose at least one target day for a weekly or custom habit',
      path: ['targetDays'],
    },
  );

export const habitEntrySchema = z.object({
  habitId: uuidSchema,
  date: dateSchema,
  completed: z.boolean(),
});

/* ------------------------------------------------------------------ */
/* Routines                                                           */
/* ------------------------------------------------------------------ */

export const routineActivityInputSchema = z.object({
  title: titleSchema,
  durationMinutes: z
    .number()
    .int('Duration must be a whole number of minutes')
    .min(0, 'Duration cannot be negative')
    .max(1440, 'Duration cannot exceed 24 hours'),
});

export const routineInputSchema = z.object({
  name: titleSchema,
  description: descriptionSchema,
  active: z.boolean(),
  // M5: a routine with zero activities is a "0 steps" card, so at least one
  // activity is required at creation.
  activities: z
    .array(routineActivityInputSchema)
    .min(1, 'Add at least one activity')
    .max(100),
});

export const routinePatchSchema = z.object({
  name: titleSchema.optional(),
  description: descriptionSchema.optional(),
  active: z.boolean().optional(),
  // Replace semantics: a supplied list becomes the full set, so it must not
  // be empty either (omit `activities` to leave them untouched).
  activities: z
    .array(routineActivityInputSchema)
    .min(1, 'Add at least one activity')
    .max(100)
    .optional(),
});

export const routineActivityPatchSchema = z.object({
  title: titleSchema.optional(),
  durationMinutes: z
    .number()
    .int('Duration must be a whole number of minutes')
    .min(0, 'Duration cannot be negative')
    .max(1440, 'Duration cannot exceed 24 hours')
    .optional(),
  order: z.number().int().min(1, 'Order must be at least 1').optional(),
});

/* ------------------------------------------------------------------ */
/* Notes                                                              */
/* ------------------------------------------------------------------ */

/** Tags: trimmed, non-empty, <= 32 chars each, <= 20 tags, de-duplicated
 * case-insensitively (first spelling wins). The DB enforces the count
 * (migration 6); per-tag rules live here because Postgres CHECK
 * constraints cannot contain subqueries over array elements. */
export const noteTagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, 'Tags cannot be empty')
      .max(32, 'Keep each tag under 32 characters'),
  )
  .max(20, 'Use at most 20 tags')
  .transform((tags) => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const tag of tags) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(tag);
      }
    }
    return unique;
  });

export const noteBodySchema = z.string().max(50000, 'Keep the note under 50,000 characters');

export const noteInputSchema = z.object({
  title: titleSchema,
  body: noteBodySchema,
  category: categorySchema,
  pinned: z.boolean().default(false),
  archived: z.boolean().default(false),
  tags: noteTagsSchema.default([]),
  goalId: nullableUuidSchema,
  taskId: nullableUuidSchema,
});

export const notePatchSchema = z.object({
  title: titleSchema.optional(),
  body: noteBodySchema.optional(),
  category: categorySchema.optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  tags: noteTagsSchema.optional(),
  goalId: nullableUuidSchema.optional(),
  taskId: nullableUuidSchema.optional(),
});

/* ------------------------------------------------------------------ */
/* Calendar events                                                    */
/* ------------------------------------------------------------------ */

/** Any parseable date-time string; the UI sends UTC ISO via toISOString().
 * Range ordering (end >= start) is checked in the service where a
 * field-specific ValidationError can be raised. */
export const dateTimeSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Use a valid date and time');

export const eventInputSchema = z.object({
  title: titleSchema,
  description: descriptionSchema,
  category: categorySchema,
  startTime: dateTimeSchema,
  endTime: dateTimeSchema,
  allDay: z.boolean().default(false),
});

export const eventPatchSchema = z.object({
  title: titleSchema.optional(),
  description: descriptionSchema.optional(),
  category: categorySchema.optional(),
  startTime: dateTimeSchema.optional(),
  endTime: dateTimeSchema.optional(),
  allDay: z.boolean().optional(),
});

/* ------------------------------------------------------------------ */
/* AI assistant                                                       */
/* ------------------------------------------------------------------ */

export const conversationTitleSchema = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(200, 'Keep the title under 200 characters');

export const aiMessageContentSchema = z
  .string()
  .trim()
  .min(1, 'Message cannot be empty')
  .max(4000, 'Keep the message under 4000 characters');

/** Proposed write-action arguments are re-validated against the SAME
 * schemas the real services use at execution time — the JSON the model
 * emits is never trusted on its own. */
export const aiActionDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
});

/* ------------------------------------------------------------------ */
/* Activity log                                                       */
/* ------------------------------------------------------------------ */

export const activityInputSchema = z.object({
  type: z.enum(activityTypeValues),
  entityType: z.enum(activityEntityValues),
  entityId: uuidSchema,
  title: titleSchema,
  description: z.string().trim().max(500, 'Keep the description under 500 characters').nullable(),
});

/* ------------------------------------------------------------------ */
/* Auth & profile                                                     */
/* ------------------------------------------------------------------ */

export const emailSchema = z.string().trim().toLowerCase().email('Use a valid email address').max(254);

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be under 128 characters');

export const signUpSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
});

/** Changing a password while signed in: the new one must differ from the old. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordSchema,
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

export const profilePatchSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80).optional(),
  bio: z.string().trim().max(500, 'Keep your bio under 500 characters').nullable().optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  dateFormat: z.string().trim().max(20).optional(),
  timeFormat: z.string().trim().max(20).optional(),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
});

/* ------------------------------------------------------------------ */
/* Parse helper                                                       */
/* ------------------------------------------------------------------ */

/**
 * Parses `input` with `schema`, throwing a `ValidationError` with readable,
 * field-prefixed messages on failure.
 */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown, label: string): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    });
    throw new ValidationError(`${label}: ${issues.join('; ')}`, issues);
  }
  return result.data;
}
