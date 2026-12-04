import type {
  ActivityLog,
  AiAction,
  AiConversation,
  AiMessage,
  CalendarEvent,
  Goal,
  Note,
  GoalCategory,
  GoalStatus,
  Habit,
  HabitEntry,
  HabitFrequency,
  Milestone,
  Priority,
  Routine,
  RoutineActivity,
  Task,
  TaskStatus,
  User,
} from '../types/planner';

export interface MilestoneRow {
  id: string;
  user_id: string;
  goal_id: string;
  title: string;
  completed: boolean;
  due_date: string | null;
  position: number;
  created_at: string;
}

export interface GoalRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: GoalCategory;
  priority: Priority;
  status: GoalStatus;
  start_date: string | null;
  target_date: string | null;
  progress: number;
  manual_progress: number;
  created_at: string;
  updated_at: string;
  goal_milestones?: MilestoneRow[];
}

export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  category: string;
  due_date: string | null;
  due_time: string | null;
  goal_id: string | null;
  parent_task_id: string | null;
  recurrence?: Task['recurrence'] | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HabitRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  category: string;
  frequency: HabitFrequency;
  target_days: number[];
  start_date: string;
  reminder_preference: boolean;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HabitEntryRow {
  id: string;
  user_id: string;
  habit_id: string;
  date: string;
  completed: boolean;
  created_at: string;
}

export interface RoutineActivityRow {
  id: string;
  user_id: string;
  routine_id: string;
  title: string;
  duration_minutes: number;
  order: number;
  created_at: string;
}

export interface RoutineRow {
  id: string;
  user_id: string;
  name: string;
  description: string;
  active: boolean;
  created_at: string;
  updated_at: string;
  routine_activities?: RoutineActivityRow[];
}

export interface ActivityLogRow {
  id: string;
  user_id: string;
  type: ActivityLog['type'];
  entity_type: ActivityLog['entityType'];
  entity_id: string;
  title: string;
  description: string | null;
  created_at: string;
}

export interface ProfileRow {
  id: string;
  name: string;
  email: string;
  bio: string | null;
  theme: User['theme'];
  date_format: string;
  time_format: string;
  week_starts_on: 0 | 1;
  created_at: string;
  updated_at: string;
}

export function mapMilestone(row: MilestoneRow): Milestone {
  return {
    id: row.id,
    goalId: row.goal_id,
    title: row.title,
    completed: row.completed,
    dueDate: row.due_date,
    position: row.position,
  };
}

export function mapGoal(row: GoalRow): Goal {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    priority: row.priority,
    status: row.status,
    startDate: row.start_date,
    targetDate: row.target_date,
    progress: row.progress,
    manualProgress: row.manual_progress,
    milestones: (row.goal_milestones ?? []).map(mapMilestone).sort((a, b) => a.position - b.position),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    category: row.category,
    dueDate: row.due_date,
    dueTime: row.due_time ? row.due_time.slice(0, 5) : null,
    goalId: row.goal_id,
    parentTaskId: row.parent_task_id,
    recurrence: row.recurrence ?? null,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    frequency: row.frequency,
    targetDays: [...row.target_days].sort((a, b) => a - b),
    startDate: row.start_date,
    reminderPreference: row.reminder_preference,
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapHabitEntry(row: HabitEntryRow): HabitEntry {
  return {
    id: row.id,
    habitId: row.habit_id,
    date: row.date,
    completed: row.completed,
    createdAt: row.created_at,
  };
}

export function mapRoutineActivity(row: RoutineActivityRow): RoutineActivity {
  return {
    id: row.id,
    routineId: row.routine_id,
    title: row.title,
    durationMinutes: row.duration_minutes,
    order: row.order,
  };
}

export function mapRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    activities: (row.routine_activities ?? [])
      .map(mapRoutineActivity)
      .sort((a, b) => a.order - b.order),
    active: row.active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapActivityLog(row: ActivityLogRow): ActivityLog {
  return {
    id: row.id,
    type: row.type,
    entityType: row.entity_type,
    entityId: row.entity_id,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
  };
}

export function mapProfile(row: ProfileRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    bio: row.bio,
    theme: row.theme,
    dateFormat: row.date_format,
    timeFormat: row.time_format,
    weekStartsOn: row.week_starts_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface NoteRow {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: string;
  pinned: boolean;
  archived: boolean;
  tags: string[];
  goal_id: string | null;
  task_id: string | null;
  created_at: string;
  updated_at: string;
}

export function mapNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    pinned: row.pinned,
    archived: row.archived,
    tags: row.tags ?? [],
    goalId: row.goal_id,
    taskId: row.task_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface CalendarEventRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  start_time: string;
  end_time: string;
  all_day: boolean;
  created_at: string;
  updated_at: string;
}

export function mapCalendarEvent(row: CalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    startTime: row.start_time,
    endTime: row.end_time,
    allDay: row.all_day,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
export interface AiConversationRow {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export function mapAiConversation(row: AiConversationRow): AiConversation {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface AiMessageRow {
  id: string;
  user_id: string;
  conversation_id: string;
  role: AiMessage['role'];
  content: string;
  tool_context: Record<string, unknown> | null;
  actions: Record<string, unknown>[] | null;
  created_at: string;
}

export function mapAiMessage(row: AiMessageRow): AiMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    toolContext: row.tool_context,
    actions: row.actions,
    createdAt: row.created_at,
  };
}

export interface AiActionRow {
  id: string;
  user_id: string;
  conversation_id: string | null;
  message_id: string | null;
  tool_name: AiAction['toolName'];
  arguments: Record<string, unknown>;
  status: AiAction['status'];
  result: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export function mapAiAction(row: AiActionRow): AiAction {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    messageId: row.message_id,
    toolName: row.tool_name,
    arguments: row.arguments,
    status: row.status,
    result: row.result,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
