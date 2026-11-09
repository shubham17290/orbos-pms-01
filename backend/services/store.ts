'use client';

import type {
  ActivityLog,
  Goal,
  Habit,
  HabitEntry,
  Milestone,
  Routine,
  RoutineActivity,
  Session,
  Task,
  User,
} from '../types/planner';

const STORAGE_KEY = 'pms_db_v1';
const SEED_VERSION = 1;

interface PMSDatabase {
  version: number;
  users: User[];
  sessions: Session[];
  goals: Goal[];
  tasks: Task[];
  habits: Habit[];
  habitEntries: HabitEntry[];
  routines: Routine[];
  routineActivities: RoutineActivity[];
  activities: ActivityLog[];
}

function generateId(prefix = 'item'): string {
  return `${prefix}_${crypto.randomUUID?.() ?? String(Date.now())}_${Math.random().toString(36).slice(2, 9)}`;
}

function nowISO(): string {
  return new Date().toISOString();
}

const SEED_USERS: User[] = [
  {
    id: 'user_1',
    name: 'Student',
    email: 'student@example.com',
    avatarUrl: null,
    bio: null,
    theme: 'system',
    dateFormat: 'MMM d, yyyy',
    timeFormat: '12',
    weekStartsOn: 1,
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
];
const SEED_GOALS: Goal[] = [
  {
    id: 'goal_1',
    title: "Complete Bachelor's Degree in Computer Science",
    description: 'Finish all remaining coursework and graduate with honors.',
    category: 'academic',
    priority: 'high',
    status: 'active',
    startDate: '2024-09-01',
    targetDate: '2026-06-15',
    progress: 65,
    milestones: [
      { id: 'milestone_1', goalId: 'goal_1', title: 'Complete Data Structures & Algorithms course', completed: true, dueDate: '2024-12-15', position: 1 },
      { id: 'milestone_2', goalId: 'goal_1', title: 'Submit final year project proposal', completed: false, dueDate: '2025-03-01', position: 2 },
      { id: 'milestone_3', goalId: 'goal_1', title: 'Final year project implementation', completed: false, dueDate: '2026-04-01', position: 3 },
    ],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
  {
    id: 'goal_2',
    title: 'Run a 10K Marathon',
    description: 'Build up cardio endurance and complete a 10K race within six months.',
    category: 'health_fitness',
    priority: 'medium',
    status: 'active',
    startDate: '2025-01-10',
    targetDate: '2025-12-01',
    progress: 30,
    milestones: [
      { id: 'milestone_4', goalId: 'goal_2', title: 'Run 3 km without stopping', completed: true, dueDate: '2025-02-01', position: 1 },
      { id: 'milestone_5', goalId: 'goal_2', title: 'Run 5 km continuously', completed: false, dueDate: '2025-04-01', position: 2 },
    ],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
  {
    id: 'goal_3',
    title: 'Learn UI/UX Design Fundamentals',
    description: 'Study design principles, typography, and Figma to improve product design skills.',
    category: 'personal_development',
    priority: 'medium',
    status: 'active',
    startDate: '2025-02-01',
    targetDate: '2025-08-01',
    progress: 15,
    milestones: [],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
  {
    id: 'goal_4',
    title: 'Save $5,000 for Emergency Fund',
    description: 'Set aside a portion of monthly income to build a financial safety net.',
    category: 'financial',
    priority: 'low',
    status: 'active',
    startDate: '2025-01-01',
    targetDate: '2025-12-31',
    progress: 20,
    milestones: [],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
  {
    id: 'goal_5',
    title: 'Publish First Mobile App',
    description: 'Design, develop, and ship a personal productivity app to the app stores.',
    category: 'career',
    priority: 'high',
    status: 'archived',
    startDate: '2024-01-01',
    targetDate: '2024-11-30',
    progress: 100,
    milestones: [],
    createdAt: nowISO(),
    updatedAt: nowISO(),
  },
];
const SEED_TASKS: Task[] = [
  { id: 'task_1', title: 'Submit Data Structures assignment', description: 'Complete graph traversal implementation and write unit tests.', status: 'completed', priority: 'urgent', category: 'Assignments', dueDate: '2025-10-20', dueTime: '23:59', goalId: 'goal_1', parentTaskId: null, completedAt: '2025-10-19T18:30:00.000Z', createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'task_2', title: 'Draft final year project proposal', description: 'Outline objectives, methodology, and expected outcomes for supervisor review.', status: 'in_progress', priority: 'high', category: 'Assignments', dueDate: '2025-11-05', dueTime: '09:00', goalId: 'goal_1', parentTaskId: null, completedAt: null, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'task_3', title: 'Morning run 5 km', description: 'Easy pace run to build endurance for the 10K goal.', status: 'todo', priority: 'medium', category: 'Health', dueDate: new Date().toISOString().slice(0, 10), dueTime: '07:00', goalId: 'goal_2', parentTaskId: null, completedAt: null, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'task_4', title: 'Review Figma auto-layout course', description: 'Watch the advanced auto-layout module and apply to current file.', status: 'todo', priority: 'low', category: 'Study', dueDate: null, dueTime: null, goalId: 'goal_3', parentTaskId: null, completedAt: null, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'task_5', title: 'Grocery shopping', description: 'Weekly grocery run for meals and snacks.', status: 'todo', priority: 'low', category: 'Personal', dueDate: null, dueTime: null, goalId: null, parentTaskId: null, completedAt: null, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'task_6', title: 'Prepare for mid-semester exams', description: 'Review lecture notes and solve past papers for all core modules.', status: 'todo', priority: 'urgent', category: 'Exams', dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10), dueTime: null, goalId: 'goal_1', parentTaskId: null, completedAt: null, createdAt: nowISO(), updatedAt: nowISO() },
];
const SEED_HABITS: Habit[] = [
  { id: 'habit_1', name: 'Morning reading', description: 'Read 20 pages of a book or article every morning after waking up.', category: 'Personal Development', frequency: 'daily', targetDays: [], startDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10), reminderPreference: true, active: true, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'habit_2', name: 'Drink 2L of water', description: 'Stay hydrated throughout the day.', category: 'Health & Fitness', frequency: 'daily', targetDays: [], startDate: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10), reminderPreference: true, active: true, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'habit_3', name: 'Weekly planning session', description: 'Review goals and plan tasks for the upcoming week every Sunday.', category: 'Productivity', frequency: 'weekly', targetDays: [0], startDate: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10), reminderPreference: false, active: true, createdAt: nowISO(), updatedAt: nowISO() },
];
const SEED_HABIT_ENTRIES: HabitEntry[] = [];
const today = new Date().toISOString().slice(0, 10);
for (const habit of SEED_HABITS) {
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const hash = `${habit.id}${date}`.split('').reduce((a, b) => a + b.charCodeAt(0), 0);
    const completed = hash % 3 !== 0;
    SEED_HABIT_ENTRIES.push({ id: `entry_${habit.id}_${date}`, habitId: habit.id, date, completed, createdAt: nowISO() });
  }
}
const SEED_ROUTINES: Routine[] = [
  { id: 'routine_1', name: 'Morning Routine', description: 'Start the day with energy and focus.', activities: [ { id: 'ra_1', routineId: 'routine_1', title: 'Wake up and hydrate', durationMinutes: 10, order: 1 }, { id: 'ra_2', routineId: 'routine_1', title: 'Light stretching', durationMinutes: 10, order: 2 }, { id: 'ra_3', routineId: 'routine_1', title: 'Review daily tasks', durationMinutes: 10, order: 3 } ], active: true, createdAt: nowISO(), updatedAt: nowISO() },
  { id: 'routine_2', name: 'Evening Routine', description: 'Wind down and prepare for tomorrow.', activities: [ { id: 'ra_4', routineId: 'routine_2', title: 'Shut down workspace', durationMinutes: 5, order: 1 }, { id: 'ra_5', routineId: 'routine_2', title: 'Prepare clothes for tomorrow', durationMinutes: 10, order: 2 }, { id: 'ra_6', routineId: 'routine_2', title: 'Read before bed', durationMinutes: 20, order: 3 } ], active: true, createdAt: nowISO(), updatedAt: nowISO() },
];
const SEED_ROUTINE_ACTIVITIES: RoutineActivity[] = [];
const SEED_ACTIVITIES: ActivityLog[] = [
  { id: 'act_1', type: 'goal_created', entityType: 'goal', entityId: 'goal_1', title: 'Created goal "Complete Bachelor\'s Degree in Computer Science"', description: 'Academic goal created with target date 2026-06-15', createdAt: nowISO() },
  { id: 'act_2', type: 'task_completed', entityType: 'task', entityId: 'task_1', title: 'Completed task "Submit Data Structures assignment"', description: 'Marked the assignment as completed ahead of the deadline', createdAt: '2025-10-19T18:30:00.000Z' },
];
let db: PMSDatabase;
function loadDatabase(): PMSDatabase {
  if (typeof window === 'undefined') {
    return {
      version: SEED_VERSION,
      users: [...SEED_USERS],
      sessions: [],
      goals: [...SEED_GOALS],
      tasks: [...SEED_TASKS],
      habits: [...SEED_HABITS],
      habitEntries: [...SEED_HABIT_ENTRIES],
      routines: [...SEED_ROUTINES],
      routineActivities: [...SEED_ROUTINE_ACTIVITIES],
      activities: [...SEED_ACTIVITIES],
    };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PMSDatabase;
      if (parsed.version === SEED_VERSION) {
        return parsed;
      }
    }
  } catch {
    // ignore parse errors and fall back to seed
  }
  return {
    version: SEED_VERSION,
    users: [...SEED_USERS],
    sessions: [],
    goals: [...SEED_GOALS],
    tasks: [...SEED_TASKS],
    habits: [...SEED_HABITS],
    habitEntries: [...SEED_HABIT_ENTRIES],
    routines: [...SEED_ROUTINES],
    routineActivities: [...SEED_ROUTINE_ACTIVITIES],
    activities: [...SEED_ACTIVITIES],
  };
}
function saveDatabase(database: PMSDatabase): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
}
export class Store {
  private db: PMSDatabase;
  private listeners = new Set<() => void>();

  constructor() {
    this.db = loadDatabase();
    saveDatabase(this.db);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }

  /* ------------------------------------------------------------------ */
  /* Users / Auth                                                       */
  /* ------------------------------------------------------------------ */

  getUsers(): User[] {
    return [...this.db.users];
  }

  getUser(id: string): User | null {
    return this.db.users.find((u) => u.id === id) ?? null;
  }

  getUserByEmail(email: string): User | null {
    return this.db.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  createUser(input: { name: string; email: string; password: string }): User {
    const user: User = {
      id: generateId('user'),
      name: input.name.trim(),
      email: input.email.toLowerCase().trim(),
      avatarUrl: null,
      bio: null,
      theme: 'system',
      dateFormat: 'MMM d, yyyy',
      timeFormat: '12',
      weekStartsOn: 1,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    this.db.users.push(user);
    this.db.sessions.push({
      id: generateId('session'),
      userId: user.id,
      token: generateId('token'),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
    saveDatabase(this.db);
    this.notify();
    return user;
  }

  authenticateUser(email: string, password: string): User | null {
    const user = this.getUserByEmail(email);
    if (!user) return null;
    if (!password || password.length < 1) return null;
    return user;
  }

  updateUser(id: string, patch: Partial<User>): User | null {
    const index = this.db.users.findIndex((u) => u.id === id);
    if (index === -1) return null;
    this.db.users[index] = { ...this.db.users[index], ...patch, updatedAt: nowISO() };
    saveDatabase(this.db);
    this.notify();
    return this.db.users[index];
  }
  /* ------------------------------------------------------------------ */
  /* Goals                                                              */
  /* ------------------------------------------------------------------ */

  getGoals(): Goal[] {
    return [...this.db.goals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getGoal(id: string): Goal | null {
    const goal = this.db.goals.find((g) => g.id === id);
    if (!goal) return null;
    return {
      ...goal,
      milestones: [...goal.milestones].sort((a, b) => a.position - b.position),
    };
  }

  createGoal(input: {
    title: string;
    description: string;
    category: string;
    priority: string;
    status: string;
    startDate: string | null;
    targetDate: string | null;
  }): Goal {
    const goal: Goal = {
      id: generateId('goal'),
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category as any,
      priority: input.priority as any,
      status: input.status as any,
      startDate: input.startDate,
      targetDate: input.targetDate,
      progress: 0,
      milestones: [],
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    this.db.goals.push(goal);
    this.db.activities.push({
      id: generateId('act'),
      type: 'goal_created',
      entityType: 'goal',
      entityId: goal.id,
      title: `Created goal "${goal.title}"`,
      description: `${input.category} goal with target date ${input.targetDate ?? 'not set'}`,
      createdAt: nowISO(),
    });
    saveDatabase(this.db);
    this.notify();
    return goal;
  }

  updateGoal(id: string, patch: {
    title?: string;
    description?: string;
    category?: string;
    priority?: string;
    status?: string;
    startDate?: string | null;
    targetDate?: string | null;
    progress?: number;
  }): void {
    const index = this.db.goals.findIndex((g) => g.id === id);
    if (index === -1) return;
    const goal = this.db.goals[index];
    this.db.goals[index] = {
      ...goal,
      ...(patch.title !== undefined && { title: patch.title.trim() }),
      ...(patch.description !== undefined && { description: patch.description.trim() }),
      ...(patch.category !== undefined && { category: patch.category as any }),
      ...(patch.priority !== undefined && { priority: patch.priority as any }),
      ...(patch.status !== undefined && { status: patch.status as any }),
      ...(patch.startDate !== undefined && { startDate: patch.startDate }),
      ...(patch.targetDate !== undefined && { targetDate: patch.targetDate }),
      ...(patch.progress !== undefined && { progress: patch.progress }),
      updatedAt: nowISO(),
    };
    saveDatabase(this.db);
    this.notify();
  }

  deleteGoal(id: string): void {
    this.db.goals = this.db.goals.filter((g) => g.id !== id);
    this.db.tasks = this.db.tasks.filter((t) => t.goalId !== id);
    saveDatabase(this.db);
    this.notify();
  }

  createMilestone(input: {
    goalId: string;
    title: string;
    dueDate: string | null;
  }): Milestone {
    const goal = this.db.goals.find((g) => g.id === input.goalId);
    const position = goal ? (goal.milestones.length > 0 ? Math.max(...goal.milestones.map((m) => m.position)) + 1 : 1) : 1;
    const milestone: Milestone = {
      id: generateId('milestone'),
      goalId: input.goalId,
      title: input.title.trim(),
      completed: false,
      dueDate: input.dueDate,
      position,
    };
    const gIndex = this.db.goals.findIndex((g) => g.id === input.goalId);
    if (gIndex !== -1) {
      this.db.goals[gIndex].milestones = [...this.db.goals[gIndex].milestones, milestone];
      this.db.goals[gIndex].updatedAt = nowISO();
    }
    saveDatabase(this.db);
    this.notify();
    return milestone;
  }

  updateMilestone(id: string, patch: { title?: string; dueDate?: string | null; completed?: boolean }): void {
    for (const goal of this.db.goals) {
      const mIndex = goal.milestones.findIndex((m) => m.id === id);
      if (mIndex !== -1) {
        goal.milestones[mIndex] = {
          ...goal.milestones[mIndex],
          ...(patch.title !== undefined && { title: patch.title.trim() }),
          ...(patch.dueDate !== undefined && { dueDate: patch.dueDate }),
          ...(patch.completed !== undefined && { completed: patch.completed }),
        };
        goal.updatedAt = nowISO();
        saveDatabase(this.db);
        this.notify();
        return;
      }
    }
  }

  deleteMilestone(id: string): void {
    for (const goal of this.db.goals) {
      const mIndex = goal.milestones.findIndex((m) => m.id === id);
      if (mIndex !== -1) {
        goal.milestones.splice(mIndex, 1);
        goal.updatedAt = nowISO();
        saveDatabase(this.db);
        this.notify();
        return;
      }
    }
  }
  /* ------------------------------------------------------------------ */
  /* Tasks                                                              */
  /* ------------------------------------------------------------------ */

  getTasks(): Task[] {
    return [...this.db.tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getTask(id: string): Task | null {
    return this.db.tasks.find((t) => t.id === id) ?? null;
  }

  createTask(input: {
    title: string;
    description: string;
    status: string;
    priority: string;
    category: string;
    dueDate: string | null;
    dueTime: string | null;
    goalId: string | null;
    parentTaskId?: string | null;
  }): Task {
    const task: Task = {
      id: generateId('task'),
      title: input.title.trim(),
      description: input.description.trim(),
      status: input.status as any,
      priority: input.priority as any,
      category: input.category.trim(),
      dueDate: input.dueDate,
      dueTime: input.dueTime,
      goalId: input.goalId,
      parentTaskId: input.parentTaskId ?? null,
      completedAt: input.status === 'completed' ? nowISO() : null,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    this.db.tasks.push(task);
    if (task.status === 'completed') {
      this.db.activities.push({
        id: generateId('act'),
        type: 'task_completed',
        entityType: 'task',
        entityId: task.id,
        title: `Completed task "${task.title}"`,
        description: task.description || null,
        createdAt: nowISO(),
      });
    }
    saveDatabase(this.db);
    this.notify();
    return task;
  }

  updateTask(id: string, patch: {
    title?: string;
    description?: string;
    status?: string;
    priority?: string;
    category?: string;
    dueDate?: string | null;
    dueTime?: string | null;
    goalId?: string | null;
    parentTaskId?: string | null;
  }): void {
    const index = this.db.tasks.findIndex((t) => t.id === id);
    if (index === -1) return;
    const task = this.db.tasks[index];
    let completedAt = task.completedAt;
    let statusChanged = false;
    if (patch.status !== undefined && patch.status !== task.status) {
      statusChanged = true;
      completedAt = patch.status === 'completed' ? nowISO() : null;
    }
    this.db.tasks[index] = {
      ...task,
      ...(patch.title !== undefined && { title: patch.title.trim() }),
      ...(patch.description !== undefined && { description: patch.description.trim() }),
      ...(patch.priority !== undefined && { priority: patch.priority as any }),
      ...(patch.category !== undefined && { category: patch.category.trim() }),
      ...(patch.dueDate !== undefined && { dueDate: patch.dueDate }),
      ...(patch.dueTime !== undefined && { dueTime: patch.dueTime }),
      ...(patch.goalId !== undefined && { goalId: patch.goalId }),
      ...(patch.parentTaskId !== undefined && { parentTaskId: patch.parentTaskId ?? null }),
      ...(patch.status !== undefined && { status: patch.status as any }),
      completedAt,
      updatedAt: nowISO(),
    };
    if (statusChanged && patch.status === 'completed') {
      this.db.activities.push({
        id: generateId('act'),
        type: 'task_completed',
        entityType: 'task',
        entityId: id,
        title: `Completed task "${task.title}"`,
        description: task.description || null,
        createdAt: nowISO(),
      });
    }
    saveDatabase(this.db);
    this.notify();
  }

  deleteTask(id: string): void {
    this.db.tasks = this.db.tasks.filter((t) => t.id !== id);
    this.db.tasks = this.db.tasks.filter((t) => t.parentTaskId !== id);
    saveDatabase(this.db);
    this.notify();
  }
  /* ------------------------------------------------------------------ */
  /* Habits                                                             */
  /* ------------------------------------------------------------------ */

  getHabits(): Habit[] {
    return [...this.db.habits].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getHabit(id: string): Habit | null {
    return this.db.habits.find((h) => h.id === id) ?? null;
  }

  createHabit(input: {
    name: string;
    description: string;
    category: string;
    frequency: string;
    targetDays: number[];
    startDate: string;
    reminderPreference: boolean;
    active: boolean;
  }): Habit {
    const habit: Habit = {
      id: generateId('habit'),
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      frequency: input.frequency as any,
      targetDays: input.targetDays,
      startDate: input.startDate,
      reminderPreference: input.reminderPreference,
      active: input.active,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    this.db.habits.push(habit);
    saveDatabase(this.db);
    this.notify();
    return habit;
  }

  updateHabit(id: string, patch: Partial<Habit>): void {
    const index = this.db.habits.findIndex((h) => h.id === id);
    if (index === -1) return;
    this.db.habits[index] = { ...this.db.habits[index], ...patch, updatedAt: nowISO() };
    saveDatabase(this.db);
    this.notify();
  }

  deleteHabit(id: string): void {
    this.db.habits = this.db.habits.filter((h) => h.id !== id);
    this.db.habitEntries = this.db.habitEntries.filter((e) => e.habitId !== id);
    saveDatabase(this.db);
    this.notify();
  }

  getHabitEntries(): HabitEntry[] {
    return [...this.db.habitEntries];
  }

  getHabitEntriesForHabit(habitId: string): HabitEntry[] {
    return this.db.habitEntries.filter((e) => e.habitId === habitId);
  }

  getHabitEntry(habitId: string, date: string): HabitEntry | null {
    return this.db.habitEntries.find((e) => e.habitId === habitId && e.date === date) ?? null;
  }

  setHabitEntry(habitId: string, date: string, completed: boolean): HabitEntry {
    const existing = this.getHabitEntry(habitId, date);
    let entry: HabitEntry;
    if (existing) {
      entry = { ...existing, completed };
      const eIndex = this.db.habitEntries.findIndex((e) => e.id === entry.id);
      this.db.habitEntries[eIndex] = entry;
    } else {
      entry = {
        id: generateId('entry'),
        habitId,
        date,
        completed,
        createdAt: nowISO(),
      };
      this.db.habitEntries.push(entry);
    }
    saveDatabase(this.db);
    this.notify();
    this.db.activities.push({
      id: generateId('act'),
      type: 'habit_completed',
      entityType: 'habit',
      entityId: habitId,
      title: completed ? `Marked habit as completed for ${date}` : `Unchecked habit for ${date}`,
      description: completed ? 'Habit checked off' : null,
      createdAt: nowISO(),
    });
    saveDatabase(this.db);
    this.notify();
    return entry;
  }
  /* ------------------------------------------------------------------ */
  /* Routines                                                           */
  /* ------------------------------------------------------------------ */

  getRoutines(): Routine[] {
    return [...this.db.routines].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getRoutine(id: string): Routine | null {
    const routine = this.db.routines.find((r) => r.id === id);
    if (!routine) return null;
    return {
      ...routine,
      activities: [...routine.activities].sort((a, b) => a.order - b.order),
    };
  }

  createRoutine(input: { name: string; description: string; active: boolean }): Routine {
    const routine: Routine = {
      id: generateId('routine'),
      name: input.name.trim(),
      description: input.description.trim(),
      activities: [],
      active: input.active,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    this.db.routines.push(routine);
    saveDatabase(this.db);
    this.notify();
    return routine;
  }

  updateRoutine(id: string, patch: Partial<Routine>): void {
    const index = this.db.routines.findIndex((r) => r.id === id);
    if (index === -1) return;
    this.db.routines[index] = { ...this.db.routines[index], ...patch, updatedAt: nowISO() };
    saveDatabase(this.db);
    this.notify();
  }

  deleteRoutine(id: string): void {
    this.db.routines = this.db.routines.filter((r) => r.id !== id);
    this.db.routineActivities = this.db.routineActivities.filter((a) => a.routineId !== id);
    saveDatabase(this.db);
    this.notify();
  }

  addRoutineActivity(input: { routineId: string; title: string; durationMinutes: number }): RoutineActivity {
    const routine = this.db.routines.find((r) => r.id === input.routineId);
    const order = routine ? (routine.activities.length > 0 ? Math.max(...routine.activities.map((a) => a.order)) + 1 : 1) : 1;
    const activity: RoutineActivity = {
      id: generateId('ra'),
      routineId: input.routineId,
      title: input.title.trim(),
      durationMinutes: input.durationMinutes,
      order,
    };
    const rIndex = this.db.routines.findIndex((r) => r.id === input.routineId);
    if (rIndex !== -1) {
      this.db.routines[rIndex].activities = [...this.db.routines[rIndex].activities, activity];
      this.db.routines[rIndex].updatedAt = nowISO();
    }
    saveDatabase(this.db);
    this.notify();
    return activity;
  }

  updateRoutineActivity(id: string, patch: Partial<RoutineActivity>): void {
    const activity = this.db.routineActivities.find((a) => a.id === id);
    if (!activity) return;
    Object.assign(activity, patch);
    const routine = this.db.routines.find((r) => r.id === activity.routineId);
    if (routine) routine.updatedAt = nowISO();
    saveDatabase(this.db);
    this.notify();
  }

  deleteRoutineActivity(id: string): void {
    const activity = this.db.routineActivities.find((a) => a.id === id);
    this.db.routineActivities = this.db.routineActivities.filter((a) => a.id !== id);
    if (activity) {
      const routine = this.db.routines.find((r) => r.id === activity.routineId);
      if (routine) routine.updatedAt = nowISO();
    }
    saveDatabase(this.db);
    this.notify();
  }

  reorderRoutineActivities(routineId: string, orderedIds: string[]): void {
    const routine = this.db.routines.find((r) => r.id === routineId);
    if (!routine) return;
    const activityMap = new Map(routine.activities.map((a) => [a.id, a]));
    routine.activities = orderedIds
      .map((id) => activityMap.get(id))
      .filter(Boolean)
      .map((a, index) => ({ ...a!, order: index + 1 }));
    routine.updatedAt = nowISO();
    saveDatabase(this.db);
    this.notify();
  }

  /* ------------------------------------------------------------------ */
  /* Activity log                                                       */
  /* ------------------------------------------------------------------ */

  getActivities(): ActivityLog[] {
    return [...this.db.activities].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  addActivity(input: {
    type: ActivityLog['type'];
    entityType: ActivityLog['entityType'];
    entityId: string;
    title: string;
    description: string | null;
  }): ActivityLog {
    const activity: ActivityLog = {
      id: generateId('act'),
      ...input,
      createdAt: nowISO(),
    };
    this.db.activities.push(activity);
    saveDatabase(this.db);
    this.notify();
    return activity;
  }

  getAllHabits(): Habit[] {
    return this.getHabits();
  }

  toggleHabitEntry(habitId: string, date: string, completed: boolean): HabitEntry {
    return this.setHabitEntry(habitId, date, completed);
  }

  /* ------------------------------------------------------------------ */
  /* Session                                                            */
  /* ------------------------------------------------------------------ */

  getSession(token: string): Session | null {
    return this.db.sessions.find((s) => s.token === token && new Date(s.expiresAt) > new Date()) ?? null;
  }

  createSession(userId: string): Session {
    const session: Session = {
      id: generateId('session'),
      userId,
      token: generateId('token'),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
    this.db.sessions.push(session);
    saveDatabase(this.db);
    return session;
  }

  deleteSession(token: string): void {
    this.db.sessions = this.db.sessions.filter((s) => s.token !== token);
    saveDatabase(this.db);
  }
}

export const store = new Store();