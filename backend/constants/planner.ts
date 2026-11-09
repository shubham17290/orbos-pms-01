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
] as const;

export const GOAL_STATUSES = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
] as const;

export const DEFAULT_TASK_CATEGORIES = ['General', 'Study', 'Assignments', 'Exams', 'Personal', 'Health'] as const;
