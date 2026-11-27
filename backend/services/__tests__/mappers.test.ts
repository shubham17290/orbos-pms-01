import { describe, expect, it } from 'vitest';
import {
  mapGoal,
  mapHabit,
  mapProfile,
  mapRoutine,
  mapTask,
} from '../mappers';

describe('mapGoal', () => {
  it('sorts embedded milestones by position', () => {
    const goal = mapGoal({
      id: 'g1',
      user_id: 'u1',
      title: 'Graduate',
      description: '',
      category: 'academic',
      priority: 'high',
      status: 'active',
      start_date: null,
      target_date: null,
      progress: 50,
      manual_progress: 50,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      goal_milestones: [
        { id: 'm2', user_id: 'u1', goal_id: 'g1', title: 'Second', completed: false, due_date: null, position: 2, created_at: '2026-01-01T00:00:00.000Z' },
        { id: 'm1', user_id: 'u1', goal_id: 'g1', title: 'First', completed: true, due_date: null, position: 1, created_at: '2026-01-01T00:00:00.000Z' },
      ],
    });
    expect(goal.milestones.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(goal.milestones[0]).toMatchObject({ goalId: 'g1', completed: true });
    expect(goal.manualProgress).toBe(50);
  });
});

describe('mapTask', () => {
  it('trims a Postgres time value to HH:MM and keeps nulls null', () => {
    const base = {
      id: 't1',
      user_id: 'u1',
      title: 'Task',
      description: '',
      status: 'todo' as const,
      priority: 'medium' as const,
      category: 'General',
      due_date: null,
      goal_id: null,
      parent_task_id: null,
      completed_at: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    };
    expect(mapTask({ ...base, due_time: '09:30:00' }).dueTime).toBe('09:30');
    expect(mapTask({ ...base, due_time: null }).dueTime).toBeNull();
  });
});

describe('mapHabit', () => {
  it('sorts target days', () => {
    const habit = mapHabit({
      id: 'h1',
      user_id: 'u1',
      name: 'Gym',
      description: '',
      category: 'Health',
      frequency: 'weekly',
      target_days: [5, 1, 3],
      start_date: '2026-11-01',
      reminder_preference: false,
      active: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    expect(habit.targetDays).toEqual([1, 3, 5]);
  });
});

describe('mapRoutine', () => {
  it('sorts activities by order', () => {
    const routine = mapRoutine({
      id: 'r1',
      user_id: 'u1',
      name: 'Morning',
      description: '',
      active: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      routine_activities: [
        { id: 'a2', user_id: 'u1', routine_id: 'r1', title: 'Second', duration_minutes: 5, order: 2, created_at: '2026-01-01T00:00:00.000Z' },
        { id: 'a1', user_id: 'u1', routine_id: 'r1', title: 'First', duration_minutes: 10, order: 1, created_at: '2026-01-01T00:00:00.000Z' },
      ],
    });
    expect(routine.activities.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(routine.activities[0].durationMinutes).toBe(10);
  });
});

describe('mapProfile', () => {
  it('maps snake_case profile columns to the User type', () => {
    const user = mapProfile({
      id: 'u1',
      name: 'Jane',
      email: 'jane@example.com',
      bio: 'Hello',
      theme: 'dark',
      date_format: 'yyyy-MM-dd',
      time_format: '24',
      week_starts_on: 0,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });
    expect(user).toMatchObject({
      bio: 'Hello',
      theme: 'dark',
      dateFormat: 'yyyy-MM-dd',
      timeFormat: '24',
      weekStartsOn: 0,
    });
  });
});
