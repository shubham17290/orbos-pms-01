import { describe, expect, it } from 'vitest';
import type { Habit, HabitEntry } from '../../types/planner';
import { calculateStreak } from '../streaks';

// 2026-11-22 is a Sunday, so 2026-11-01 is a Sunday and 2026-11-18 a Wednesday.
function habit(overrides: Partial<Habit>): Habit {
  return {
    id: 'h1',
    name: 'Test habit',
    description: '',
    category: 'General',
    frequency: 'daily',
    targetDays: [],
    startDate: '2026-11-01',
    reminderPreference: false,
    active: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

function entries(dates: string[]): HabitEntry[] {
  return dates.map((date, index) => ({
    id: `e${index}`,
    habitId: 'h1',
    date,
    completed: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  }));
}

describe('calculateStreak for daily habits', () => {
  it('counts consecutive days ending today', () => {
    const result = calculateStreak(
      habit({}),
      entries(['2026-11-18', '2026-11-19', '2026-11-20']),
      '2026-11-20',
    );
    expect(result).toEqual({ current: 3, longest: 3 });
  });

  it('tolerates today being uncompleted so far', () => {
    const result = calculateStreak(
      habit({}),
      entries(['2026-11-18', '2026-11-19']),
      '2026-11-20',
    );
    expect(result).toEqual({ current: 2, longest: 2 });
  });

  it('breaks the current streak on a missed day but keeps the longest run', () => {
    const result = calculateStreak(
      habit({}),
      entries(['2026-11-15', '2026-11-16', '2026-11-18', '2026-11-19', '2026-11-20']),
      '2026-11-20',
    );
    expect(result).toEqual({ current: 3, longest: 3 });
  });

  it('ignores entries before the start date', () => {
    const result = calculateStreak(
      habit({ startDate: '2026-11-18' }),
      entries(['2026-11-01', '2026-11-18', '2026-11-19', '2026-11-20']),
      '2026-11-20',
    );
    expect(result).toEqual({ current: 3, longest: 3 });
  });
});

describe('calculateStreak for weekly habits', () => {
  const sundays = habit({ frequency: 'weekly', targetDays: [0] });

  it('counts only target days', () => {
    const result = calculateStreak(
      sundays,
      entries(['2026-11-01', '2026-11-08', '2026-11-15']),
      '2026-11-18',
    );
    expect(result).toEqual({ current: 3, longest: 3 });
  });

  it('breaks the streak on a missed target day', () => {
    const result = calculateStreak(
      sundays,
      entries(['2026-11-01', '2026-11-15']),
      '2026-11-18',
    );
    expect(result).toEqual({ current: 1, longest: 1 });
  });

  it('does not end the streak when today is a target day not yet done', () => {
    const wednesdays = habit({ frequency: 'weekly', targetDays: [3] });
    const result = calculateStreak(
      wednesdays,
      entries(['2026-11-04', '2026-11-11']),
      '2026-11-18',
    );
    expect(result).toEqual({ current: 2, longest: 2 });
  });

  it('falls back to every day when no target days are set', () => {
    const result = calculateStreak(
      habit({ frequency: 'weekly', targetDays: [] }),
      entries(['2026-11-19', '2026-11-20']),
      '2026-11-20',
    );
    expect(result).toEqual({ current: 2, longest: 2 });
  });
});

describe('calculateStreak edge cases', () => {
  it('returns zeros with no entries or a future start date', () => {
    expect(calculateStreak(habit({}), [], '2026-11-20')).toEqual({ current: 0, longest: 0 });
    expect(
      calculateStreak(habit({ startDate: '2026-12-01' }), [], '2026-11-20'),
    ).toEqual({ current: 0, longest: 0 });
  });
});
