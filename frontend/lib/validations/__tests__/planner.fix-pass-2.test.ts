import { describe, expect, it } from 'vitest';
import {
  goalFormSchema,
  habitFormSchema,
  milestoneFormSchema,
  routineFormSchema,
  taskFormSchema,
} from '@/lib/validations/planner';

const validGoal = {
  title: 'Run a marathon',
  description: '',
  category: 'health_fitness',
  priority: 'medium',
  status: 'active',
  startDate: '2026-12-01',
  targetDate: '2027-06-01',
  progress: 0,
};

const validTask = {
  title: 'Study',
  description: '',
  status: 'todo',
  priority: 'high',
  category: 'Study',
  dueDate: '2026-11-30',
  dueTime: '',
  goalId: '',
};

describe('dateKey real-date check (L15)', () => {
  it('rejects impossible dates that pass the yyyy-MM-dd regex', () => {
    expect(goalFormSchema.safeParse({ ...validGoal, startDate: '2026-02-30' }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...validGoal, targetDate: '2026-02-30' }).success).toBe(false);
    expect(
      taskFormSchema.safeParse({ ...validTask, dueDate: '2026-02-30' }).success,
    ).toBe(false);
    expect(
      milestoneFormSchema.safeParse({ title: 'Step', dueDate: '2026-04-31' }).success,
    ).toBe(false);
  });

  it('accepts real dates and empty (unset) dates', () => {
    expect(goalFormSchema.safeParse({ ...validGoal, startDate: '2026-02-28' }).success).toBe(true);
    expect(goalFormSchema.safeParse({ ...validGoal, startDate: '' }).success).toBe(true);
    // 2028 is a leap year, so Feb 29 is real there. (The target date moves
    // too — the form requires targetDate >= startDate.)
    expect(
      goalFormSchema.safeParse({ ...validGoal, startDate: '2028-02-29', targetDate: '2028-06-01' })
        .success,
    ).toBe(true);
    expect(goalFormSchema.safeParse({ ...validGoal, startDate: '2027-02-29' }).success).toBe(false);
  });
});

describe('goal form progress field (M2)', () => {
  it('accepts progress 0-100 and rejects anything outside it', () => {
    expect(goalFormSchema.safeParse({ ...validGoal, progress: 40 }).success).toBe(true);
    expect(goalFormSchema.safeParse({ ...validGoal, progress: 0 }).success).toBe(true);
    expect(goalFormSchema.safeParse({ ...validGoal, progress: 100 }).success).toBe(true);
    expect(goalFormSchema.safeParse({ ...validGoal, progress: 101 }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...validGoal, progress: -1 }).success).toBe(false);
    expect(goalFormSchema.safeParse({ ...validGoal, progress: 12.5 }).success).toBe(false);
  });
});

describe('habit form target days (M4)', () => {
  const base = {
    name: 'Gym',
    description: '',
    category: 'Health',
    frequency: 'weekly',
    targetDays: [] as number[],
    startDate: '2026-11-22',
  };

  it('rejects a weekly habit with no target days', () => {
    expect(habitFormSchema.safeParse(base).success).toBe(false);
  });

  it('accepts a weekly habit with days and a daily habit without any', () => {
    expect(habitFormSchema.safeParse({ ...base, targetDays: [1] }).success).toBe(true);
    expect(
      habitFormSchema.safeParse({ ...base, frequency: 'daily' }).success,
    ).toBe(true);
  });
});

describe('routine form activities (M5)', () => {
  it('rejects a routine with no activities', () => {
    expect(
      routineFormSchema.safeParse({ name: 'Morning', description: '', activities: [] }).success,
    ).toBe(false);
  });

  it('accepts a routine with at least one activity', () => {
    expect(
      routineFormSchema.safeParse({
        name: 'Morning',
        description: '',
        activities: [{ title: 'Stretch', durationMinutes: 5 }],
      }).success,
    ).toBe(true);
  });
});
