export const GOAL_CATEGORIES = [
  { value: 'academic', label: 'Academic' },
  { value: 'career', label: 'Career' },
  { value: 'personal_development', label: 'Personal Development' },
  { value: 'health_fitness', label: 'Health & Fitness' },
  { value: 'financial', label: 'Financial' },
  { value: 'other', label: 'Other' },
] as const;

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
] as const;

export const TASK_STATUSES = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;

export const GOAL_STATUSES = [
  // 'active' is the spec's "In Progress" (kept as the stored value for
  // backward compatibility; the label follows the spec).
  { value: 'active', label: 'In Progress' },
  { value: 'not_started', label: 'Not started' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'archived', label: 'Archived' },
] as const;

export const DEFAULT_TASK_CATEGORIES = ['General', 'Study', 'Assignments', 'Exams', 'Personal', 'Health'] as const;
