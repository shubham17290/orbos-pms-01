import type { GOAL_CATEGORIES, GOAL_STATUSES, PRIORITIES, TASK_STATUSES } from '../constants/planner';

export type GoalCategory = (typeof GOAL_CATEGORIES)[number]['value'];
export type GoalStatus = (typeof GOAL_STATUSES)[number]['value'];
export type Priority = (typeof PRIORITIES)[number]['value'];
export type TaskStatus = (typeof TASK_STATUSES)[number]['value'];

export interface Milestone {
  id: string;
  goalId: string;
  title: string;
  completed: boolean;
  dueDate: string | null;
  position: number;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  startDate: string | null;
  targetDate: string | null;
  /** Current display progress (0-100): derived from milestones/tasks when
   * they exist, otherwise the manual value below. */
  progress: number;
  /** The user's own manual progress setting (0-100). Stored separately
   * (M2) so derived recalcs that overwrite `progress` can never destroy
   * the value the rule falls back to. */
  manualProgress: number;
  milestones: Milestone[];
  createdAt: string;
  updatedAt: string;
}

export type RecurrenceRule = 'daily' | 'weekly' | 'monthly';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  dueDate: string | null;
  dueTime: string | null;
  goalId: string | null;
  parentTaskId: string | null;
  /** Recurrence rule; the next occurrence is spawned by the service on
   * completion. null/undefined = one-off task. */
  recurrence?: RecurrenceRule | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Habits                                                             */
/* ------------------------------------------------------------------ */

export type HabitFrequency = 'daily' | 'weekly' | 'custom';

export interface Habit {
  id: string;
  name: string;
  description: string;
  category: string;
  frequency: HabitFrequency;
  targetDays: number[]; // weekday indices (0 = Sunday) for weekly habits
  startDate: string; // yyyy-MM-dd
  reminderPreference: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitEntry {
  id: string;
  habitId: string;
  date: string; // yyyy-MM-dd
  completed: boolean;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Routines                                                           */
/* ------------------------------------------------------------------ */

export interface RoutineActivity {
  id: string;
  routineId: string;
  title: string;
  durationMinutes: number;
  order: number;
}

export interface Routine {
  id: string;
  name: string;
  description: string;
  activities: RoutineActivity[]; // restored original type
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Notes                                                              */
/* ------------------------------------------------------------------ */

export interface Note {
  id: string;
  title: string;
  /** Markdown body (rendered client-side; never raw HTML). */
  body: string;
  category: string;
  pinned: boolean;
  archived: boolean;
  tags: string[];
  goalId: string | null;
  taskId: string | null;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Calendar events                                                    */
/* ------------------------------------------------------------------ */

export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  category: string;
  /** UTC ISO timestamp of the event start. All-day events store their
   * day bounds here (00:00 / 23:59:59) and set `allDay`. */
  startTime: string;
  endTime: string;
  allDay: boolean;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* AI assistant                                                       */
/* ------------------------------------------------------------------ */

export type AiRole = 'user' | 'assistant' | 'system' | 'tool';

export type AiToolName =
  | 'create_task'
  | 'create_goal'
  | 'create_milestone'
  | 'update_task'
  | 'create_calendar_event';

export type AiActionStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';

export interface AiConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  role: AiRole;
  content: string;
  /** Compact snapshot of the read-tool results the assistant answered
   * from (audit trail; spec §13: AI must not invent personal history). */
  toolContext: Record<string, unknown> | null;
  /** Proposed write actions attached to this assistant message
   * (denormalized preview; authoritative state in aiActions). */
  actions: Record<string, unknown>[] | null;
  createdAt: string;
}

export interface AiAction {
  id: string;
  conversationId: string | null;
  messageId: string | null;
  toolName: AiToolName;
  arguments: Record<string, unknown>;
  status: AiActionStatus;
  /** The actual service outcome (or error) after execution — the
   * execution log required by spec §13. */
  result: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

/* ------------------------------------------------------------------ */
/* Activity log                                                       */
/* ------------------------------------------------------------------ */

export type ActivityType =
  | 'goal_created'
  | 'goal_completed'
  | 'task_created'
  | 'task_completed'
  | 'habit_completed'
  | 'routine_completed';

export interface ActivityLog {
  id: string;
  type: ActivityType;
  entityType: 'goal' | 'task' | 'habit' | 'routine';
  entityId: string;
  title: string;
  description: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

export interface User {
  id: string;
  name: string;
  email: string;
  bio: string | null;
  theme: 'light' | 'dark' | 'system';
  dateFormat: string;
  timeFormat: string;
  weekStartsOn: 0 | 1;
  createdAt: string;
  updatedAt: string;
}
