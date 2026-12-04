import { describe, expect, it } from 'vitest';
import { advanceDate, shouldSpawnNext } from '../recurrence';

describe('advanceDate', () => {
  it('advances daily by one day', () => {
    expect(advanceDate('2026-12-04', 'daily')).toBe('2026-12-05');
    expect(advanceDate('2026-11-30', 'daily')).toBe('2026-12-01');
  });

  it('advances weekly by seven days', () => {
    expect(advanceDate('2026-12-04', 'weekly')).toBe('2026-12-11');
    expect(advanceDate('2026-12-30', 'weekly')).toBe('2027-01-06');
  });

  it('advances monthly and clamps to the month length (Jan 31 → Feb 28)', () => {
    expect(advanceDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDate('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(advanceDate('2026-12-31', 'monthly')).toBe('2027-01-31');
    // Leap year: Feb 29 2028 → Mar 29 (not clamped), Jan 30 2028 → Feb 29.
    expect(advanceDate('2028-01-30', 'monthly')).toBe('2028-02-29');
    expect(advanceDate('2028-02-29', 'monthly')).toBe('2028-03-29');
  });
});

describe('shouldSpawnNext', () => {
  it('accepts only the three rules and rejects one-off tasks', () => {
    expect(shouldSpawnNext('daily')).toBe(true);
    expect(shouldSpawnNext('weekly')).toBe(true);
    expect(shouldSpawnNext('monthly')).toBe(true);
    expect(shouldSpawnNext(null)).toBe(false);
    expect(shouldSpawnNext(undefined)).toBe(false);
    expect(shouldSpawnNext('yearly')).toBe(false);
  });
});
