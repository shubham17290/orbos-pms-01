import { describe, expect, it } from 'vitest';
import {
  goalInputSchema,
  habitInputSchema,
  habitPatchSchema,
  parseInput,
  routineInputSchema,
  routinePatchSchema,
} from '../../lib/validation';

describe('habit validation (M4)', () => {
  const base = {
    name: 'Gym',
    description: '',
    category: 'Health',
    frequency: 'weekly' as const,
    startDate: '2026-11-22',
    reminderPreference: false,
  };

  it('rejects a weekly habit with no target days', () => {
    expect(() => parseInput(habitInputSchema, { ...base, targetDays: [] }, 'Habit')).toThrow(
      /at least one target day/,
    );
  });

  it('accepts a weekly habit with target days and a daily habit without any', () => {
    expect(parseInput(habitInputSchema, { ...base, targetDays: [1, 3] }, 'Habit').targetDays).toEqual([
      1, 3,
    ]);
    expect(
      parseInput(habitInputSchema, { ...base, frequency: 'daily', targetDays: [] }, 'Habit')
        .frequency,
    ).toBe('daily');
  });

  it('rejects a patch that switches to weekly with an empty day list', () => {
    expect(() =>
      parseInput(habitPatchSchema, { frequency: 'weekly', targetDays: [] }, 'Habit'),
    ).toThrow(/at least one target day/);
    expect(
      parseInput(habitPatchSchema, { targetDays: [5] }, 'Habit').targetDays,
    ).toEqual([5]);
  });
});

describe('routine validation (M5)', () => {
  const base = { name: 'Morning', description: '', active: true };

  it('rejects a routine with no activities or an empty list', () => {
    // A missing key is zod's "Required"; an empty list gets the friendly
    // message. Both reject — the routine is never created either way.
    expect(() => parseInput(routineInputSchema, base, 'Routine')).toThrow(/Required/);
    expect(() => parseInput(routineInputSchema, { ...base, activities: [] }, 'Routine')).toThrow(
      /at least one activity/,
    );
  });

  it('accepts a routine with at least one activity', () => {
    const parsed = parseInput(
      routineInputSchema,
      { ...base, activities: [{ title: 'Stretch', durationMinutes: 5 }] },
      'Routine',
    );
    expect(parsed.activities).toHaveLength(1);
  });

  it('rejects replacing the activities with an empty list, but allows omitting them', () => {
    expect(() => parseInput(routinePatchSchema, { activities: [] }, 'Routine')).toThrow(
      /at least one activity/,
    );
    expect(parseInput(routinePatchSchema, { name: 'Renamed' }, 'Routine').name).toBe('Renamed');
  });
});

describe('goal progress validation (M2)', () => {
  const base = {
    title: 'Run a marathon',
    description: '',
    category: 'health_fitness' as const,
    priority: 'medium' as const,
    status: 'active' as const,
    startDate: '2026-12-01',
    targetDate: '2027-06-01',
  };

  it('accepts a manual progress value and defaults it to undefined when omitted', () => {
    expect(parseInput(goalInputSchema, { ...base, progress: 40 }, 'Goal').progress).toBe(40);
    expect(parseInput(goalInputSchema, base, 'Goal').progress).toBeUndefined();
  });

  it('rejects progress outside 0-100', () => {
    expect(() => parseInput(goalInputSchema, { ...base, progress: 101 }, 'Goal')).toThrow();
    expect(() => parseInput(goalInputSchema, { ...base, progress: -1 }, 'Goal')).toThrow();
  });
});
