import { describe, expect, it } from 'vitest';
import type { Goal } from '@backend/types/planner';
import {
  filterMilestones,
  flattenMilestones,
  milestoneStats,
  sortMilestones,
} from '../utils/milestones-overview';

function goalFixture(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    title: 'Master DBMS',
    description: '',
    category: 'academic',
    priority: 'high',
    status: 'active',
    startDate: null,
    targetDate: null,
    progress: 0,
    manualProgress: 0,
    milestones: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const fixtures = () => [
  goalFixture({
    milestones: [
      { id: 'm1', goalId: 'goal-1', title: 'Finish ER diagrams', completed: false, dueDate: '2026-12-01', position: 0 }, // overdue
      { id: 'm2', goalId: 'goal-1', title: 'Read normalization chapter', completed: false, dueDate: '2026-12-20', position: 1 }, // pending
      { id: 'm3', goalId: 'goal-1', title: 'Practice SQL joins', completed: true, dueDate: null, position: 2 }, // completed
    ],
  }),
  goalFixture({ id: 'goal-2', title: 'Learn GATE syllabus', status: 'active', milestones: [
    { id: 'm4', goalId: 'goal-2', title: 'Cover discrete math', completed: false, dueDate: '2026-12-25', position: 0 },
  ] }),
];

describe('flattenMilestones', () => {
  it('collects milestones across goals with their parent goal info', () => {
    const flat = flattenMilestones(fixtures());
    expect(flat).toHaveLength(4);
    expect(flat.find((m) => m.id === 'm4')?.goalTitle).toBe('Learn GATE syllabus');
    expect(flat.every((m) => m.goalId && m.goalCategory)).toBe(true);
  });
});

describe('milestoneStats', () => {
  it('separates pending, completed and overdue (no double counting)', () => {
    const stats = milestoneStats(flattenMilestones(fixtures()), '2026-12-04');
    expect(stats).toEqual({ total: 4, pending: 2, completed: 1, overdue: 1 });
  });
});

describe('filterMilestones', () => {
  const flat = flattenMilestones(fixtures());
  it('filters each bucket', () => {
    expect(filterMilestones(flat, 'pending', '2026-12-04').map((m) => m.id)).toEqual(['m2', 'm4']);
    expect(filterMilestones(flat, 'overdue', '2026-12-04').map((m) => m.id)).toEqual(['m1']);
    expect(filterMilestones(flat, 'completed', '2026-12-04').map((m) => m.id)).toEqual(['m3']);
    expect(filterMilestones(flat, 'all', '2026-12-04')).toHaveLength(4);
  });
});

describe('sortMilestones', () => {
  it('sinks completed milestones and orders by due date with nulls last', () => {
    const sorted = sortMilestones(flattenMilestones(fixtures()));
    expect(sorted.map((m) => m.id)).toEqual(['m1', 'm2', 'm4', 'm3']);
  });
});
