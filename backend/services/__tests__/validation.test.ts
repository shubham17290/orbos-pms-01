import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../lib/errors';
import {
  dateSchema,
  goalInputSchema,
  habitInputSchema,
  parseInput,
  taskInputSchema,
  timeSchema,
  uuidSchema,
} from '../../lib/validation';

const GOAL_ID = '11111111-1111-4111-8111-111111111111';

describe('dateSchema', () => {
  it('accepts a real calendar date', () => {
    expect(dateSchema.safeParse('2026-02-28').success).toBe(true);
  });

  it('rejects impossible dates, not just wrong shapes', () => {
    expect(dateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(dateSchema.safeParse('2026-13-01').success).toBe(false);
    expect(dateSchema.safeParse('2026-2-3').success).toBe(false);
    expect(dateSchema.safeParse('abc').success).toBe(false);
  });
});

describe('timeSchema', () => {
  it('accepts 24-hour times', () => {
    expect(timeSchema.safeParse('09:30').success).toBe(true);
    expect(timeSchema.safeParse('23:59').success).toBe(true);
  });

  it('rejects out-of-range times', () => {
    expect(timeSchema.safeParse('24:00').success).toBe(false);
    expect(timeSchema.safeParse('12:60').success).toBe(false);
    expect(timeSchema.safeParse('9:30').success).toBe(false);
  });
});

describe('uuidSchema', () => {
  it('rejects the old mock-style ids', () => {
    expect(uuidSchema.safeParse('goal_1').success).toBe(false);
    expect(uuidSchema.safeParse('not-an-id').success).toBe(false);
  });
});

describe('taskInputSchema', () => {
  const valid = {
    title: 'Submit assignment',
    description: '',
    status: 'todo',
    priority: 'high',
    category: 'Assignments',
    dueDate: '2026-11-30',
    dueTime: '23:59',
    goalId: GOAL_ID,
  };

  it('accepts a complete valid task', () => {
    expect(taskInputSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects an empty title, a bad status, and a dangling-looking goal id', () => {
    expect(taskInputSchema.safeParse({ ...valid, title: '  ' }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...valid, status: 'archived' }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...valid, goalId: 'goal_1' }).success).toBe(false);
    expect(taskInputSchema.safeParse({ ...valid, dueDate: '30-11-2026' }).success).toBe(false);
  });
});

describe('goalInputSchema', () => {
  it('rejects a target date before the start date', () => {
    const result = goalInputSchema.safeParse({
      title: 'Graduate',
      description: '',
      category: 'academic',
      priority: 'high',
      status: 'active',
      startDate: '2026-06-01',
      targetDate: '2026-01-01',
    });
    expect(result.success).toBe(false);
  });
});

describe('habitInputSchema', () => {
  it('rejects weekday indices outside 0-6', () => {
    const base = {
      name: 'Read',
      description: '',
      category: 'Personal',
      frequency: 'weekly',
      startDate: '2026-11-01',
      reminderPreference: false,
    };
    expect(habitInputSchema.safeParse({ ...base, targetDays: [7] }).success).toBe(false);
    expect(habitInputSchema.safeParse({ ...base, targetDays: [-1] }).success).toBe(false);
    expect(habitInputSchema.safeParse({ ...base, targetDays: [0, 3] }).success).toBe(true);
  });
});

describe('parseInput', () => {
  it('throws a ValidationError naming the bad field', () => {
    try {
      parseInput(taskInputSchema, { title: '' }, 'Task');
      expect.unreachable('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      const validation = error as ValidationError;
      expect(validation.code).toBe('validation_error');
      expect(validation.message).toContain('title');
    }
  });
});
