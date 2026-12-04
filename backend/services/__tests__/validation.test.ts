import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../lib/errors';
import {
  changePasswordSchema,
  dateSchema,
  emailSchema,
  goalInputSchema,
  habitInputSchema,
  parseInput,
  passwordSchema,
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

  // Custom frequency (Phase 04 remainder): same >= 1 target day rule as weekly.
  it('accepts a custom habit with target days and rejects one without', () => {
    const base = {
      name: 'Read',
      description: '',
      category: 'Personal',
      frequency: 'custom',
      startDate: '2026-11-01',
      reminderPreference: false,
    };
    expect(habitInputSchema.safeParse({ ...base, targetDays: [1, 5] }).success).toBe(true);
    expect(habitInputSchema.safeParse({ ...base, targetDays: [] }).success).toBe(false);
  });
});

describe('emailSchema', () => {
  it('trims and lowercases the address so the same email always matches', () => {
    expect(emailSchema.safeParse('  Ada@Example.COM ').success).toBe(true);
    expect(emailSchema.parse('  Ada@Example.COM ')).toBe('ada@example.com');
  });

  it('rejects malformed addresses', () => {
    expect(emailSchema.safeParse('not-an-email').success).toBe(false);
    expect(emailSchema.safeParse('ada@').success).toBe(false);
    expect(emailSchema.safeParse('').success).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('accepts an 8+ character password and rejects a short one', () => {
    expect(passwordSchema.safeParse('secret12').success).toBe(true);
    expect(passwordSchema.safeParse('secret1').success).toBe(false);
    expect(passwordSchema.safeParse('short').success).toBe(false);
    expect(passwordSchema.safeParse('').success).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('accepts a new password different from the current one', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'oldpass1', newPassword: 'newpass1' })
        .success,
    ).toBe(true);
  });

  it('rejects a new password identical to the current one or too short', () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'samepass', newPassword: 'samepass' })
        .success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: 'oldpass1', newPassword: 'tiny' })
        .success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ currentPassword: '', newPassword: 'newpass1' }).success,
    ).toBe(false);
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
