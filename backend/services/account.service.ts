import { requireUserId } from '../lib/current-user';
import { getSupabase } from '../lib/supabase';
import type {
  ActivityLog,
  Goal,
  Habit,
  HabitEntry,
  Milestone,
  Routine,
  RoutineActivity,
  Task,
  User,
} from '../types/planner';
import { fetchActivities } from './activity.service';
import { fetchGoals } from './goals.service';
import { fetchHabitEntriesForHabits, fetchHabits } from './habits.service';
import { mapProfile, type ProfileRow } from './mappers';
import { toApiError } from './result';
import { fetchRoutines } from './routines.service';
import { fetchTasks } from './tasks.service';

/**
 * Everything the signed-in user owns, keyed by table name so the JSON
 * download is a faithful per-table backup. The child tables
 * (`goal_milestones`, `routine_activities`) come from the relations the
 * goals/routines fetches already embed; `habit_entries` comes from one
 * batched query through the habits service. Rows are the mapped domain objects,
 * not raw PostgREST rows.
 */
export interface UserDataExport {
  exportedAt: string;
  profiles: User[];
  goals: Goal[];
  goal_milestones: Milestone[];
  tasks: Task[];
  habits: Habit[];
  habit_entries: HabitEntry[];
  routines: Routine[];
  routine_activities: RoutineActivity[];
  activity_logs: ActivityLog[];
}

/* The profile row is keyed by `id` (= the auth user id), not `user_id` —
   see backend/services/auth.service.ts `ensureProfile`. */
async function fetchProfile(userId: string): Promise<User | null> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return data ? mapProfile(data as ProfileRow) : null;
}

export async function exportUserData(): Promise<UserDataExport> {
  const userId = await requireUserId();
  const [profile, goals, tasks, habits, routines, activityLogs] = await Promise.all([
    fetchProfile(userId),
    fetchGoals(),
    fetchTasks(),
    fetchHabits(),
    fetchRoutines(),
    fetchActivities(),
  ]);
  // One batched habit_entries query (was one fetchHabitEntries per habit).
  // The export must stay complete, so this is uncapped like before.
  const groupedEntries = await fetchHabitEntriesForHabits(habits.map((habit) => habit.id));
  const habitEntries = habits.flatMap((habit) => groupedEntries[habit.id] ?? []);
  return {
    exportedAt: new Date().toISOString(),
    profiles: profile ? [profile] : [],
    goals,
    goal_milestones: goals.flatMap((goal) => goal.milestones),
    tasks,
    habits,
    habit_entries: habitEntries,
    routines,
    routine_activities: routines.flatMap((routine) => routine.activities),
    activity_logs: activityLogs,
  };
}

/**
 * Deletes every row the signed-in user owns, across all 9 tables. Child
 * tables go first so a foreign key never blocks a parent delete even if a
 * cascade is ever removed; every delete is scoped by the validated session
 * user id, so another user's rows can never match.
 *
 * This deletes DATA only. The Supabase Auth user itself is NOT deleted
 * here: that needs the `service_role` key (an Edge Function or the
 * Supabase dashboard), and that key must never touch browser code. After
 * this runs the user can still sign in — into an empty account — until
 * the Auth user is removed separately.
 */
const ACCOUNT_TABLES: Array<{ table: string; column: 'user_id' | 'id' }> = [
  { table: 'goal_milestones', column: 'user_id' },
  { table: 'habit_entries', column: 'user_id' },
  { table: 'routine_activities', column: 'user_id' },
  { table: 'goals', column: 'user_id' },
  { table: 'tasks', column: 'user_id' },
  { table: 'habits', column: 'user_id' },
  { table: 'routines', column: 'user_id' },
  { table: 'activity_logs', column: 'user_id' },
  { table: 'profiles', column: 'id' },
];

export async function deleteAccountData(): Promise<void> {
  const userId = await requireUserId();
  for (const { table, column } of ACCOUNT_TABLES) {
    const { error } = await getSupabase().from(table).delete().eq(column, userId);
    if (error) throw toApiError(error);
  }
}
