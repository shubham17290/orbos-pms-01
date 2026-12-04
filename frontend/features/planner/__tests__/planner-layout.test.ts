import { describe, expect, it } from 'vitest';
import { buildMonthGrid, isInMonth, sortTimeline } from '../utils/planner-layout';

describe('buildMonthGrid', () => {
  it('produces a stable 6×7 grid starting on the configured weekday', () => {
    // December 2026 starts on a Tuesday; with weekStartsOn=1 the first
    // cell is Monday Nov 30.
    const grid = buildMonthGrid(new Date('2026-12-15'), 1);
    expect(grid).toHaveLength(6);
    expect(grid[0]).toHaveLength(7);
    expect(grid[0][0]).toBe('2026-11-30');
    // Last cell: grid start (Nov 30) + 41 days.
    expect(grid[5][6]).toBe('2027-01-10');
  });

  it('respects a Sunday week start', () => {
    const grid = buildMonthGrid(new Date('2026-12-15'), 0);
    // Dec 2026: the week containing Dec 1 starts on Sunday Nov 29.
    expect(grid[0][0]).toBe('2026-11-29');
  });

  it('always contains every day of the rendered month', () => {
    const grid = buildMonthGrid(new Date('2026-02-10'), 1);
    const flat = grid.flat();
    for (let day = 1; day <= 28; day += 1) {
      expect(flat).toContain(`2026-02-${String(day).padStart(2, '0')}`);
    }
  });
});

describe('isInMonth', () => {
  it('dims leading/trailing neighbour-month cells', () => {
    expect(isInMonth('2026-11-30', new Date('2026-12-15'))).toBe(false);
    expect(isInMonth('2026-12-15', new Date('2026-12-15'))).toBe(true);
    expect(isInMonth('2027-01-11', new Date('2026-12-15'))).toBe(false);
  });
});

describe('sortTimeline', () => {
  it('orders timed entries first and keeps all-day/untimed last, stably', () => {
    const entries = [
      { kind: 'task' as const, id: 't1', title: 'Zebra report', timeLabel: null, meta: 'high', completed: false },
      { kind: 'event' as const, id: 'e1', title: 'Standup', timeLabel: '9:00 AM', meta: 'General', completed: false },
      { kind: 'event' as const, id: 'e2', title: 'Company offsite', timeLabel: 'All day', meta: 'General', completed: false },
      { kind: 'task' as const, id: 't2', title: 'Alpha essay', timeLabel: '11:59 PM', meta: 'medium', completed: false },
    ];
    const sorted = sortTimeline(entries, '2026-12-04');
    expect(sorted.map((entry) => entry.id)).toEqual(['e1', 't2', 'e2', 't1']);
  });
});
