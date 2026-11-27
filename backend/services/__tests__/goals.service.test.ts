import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  createGoal,
  createMilestone,
  deleteGoal,
  deleteMilestone,
  fetchGoal,
  fetchGoals,
  updateGoal,
  updateMilestone,
} from '../goals.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const GOAL_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_GOAL_ID = '44444444-4444-4444-8444-444444444444';
const MILESTONE_A = '55555555-5555-4555-8555-555555555555';
const MILESTONE_B = '66666666-6666-4666-8666-666666666666';
const MISSING_ID = '77777777-7777-4777-8777-777777777777';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/**
 * Minimal in-memory stand-in for the Supabase query builder (same shape as
 * the tasks/habits tests). Selecting from `goals` embeds the matching
 * `goal_milestones` rows, the way PostgREST does for `select('*, goal_milestones(*)')`.
 */
class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private orderings: Array<{ column: string; ascending: boolean }> = [];
  private mode: 'many' | 'single' | 'maybeSingle' = 'many';

  constructor(
    private table: string,
    private tables: Record<string, Row[]>,
  ) {}

  select(): this {
    return this;
  }

  insert(payload: Row | Row[]): this {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.op = 'update';
    this.payload = payload;
    return this;
  }

  delete(): this {
    this.op = 'delete';
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  order(column: string, options: { ascending: boolean }): this {
    this.orderings.push({ column, ascending: options.ascending });
    return this;
  }

  single(): this {
    this.mode = 'single';
    return this;
  }

  maybeSingle(): this {
    this.mode = 'maybeSingle';
    return this;
  }

  then(onFulfilled: (value: QueryResult) => unknown, onRejected?: (reason: unknown) => unknown): unknown {
    return Promise.resolve(this.execute()).then(onFulfilled, onRejected);
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => row[filter.column] === filter.value);
  }

  private embed(row: Row): Row {
    if (this.table !== 'goals') return { ...row };
    return {
      ...row,
      // Copies, like the JSON PostgREST returns: a fetched row must not
      // mutate when the service later updates the stored row.
      goal_milestones: (this.tables.goal_milestones ?? [])
        .filter((m) => m.goal_id === row.id)
        .map((m) => ({ ...m })),
    };
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'insert') {
      const payloads = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const inserted = payloads.map((item, index) => {
        const row: Row = {
          ...item,
          // A real UUID: service code validates ids against the UUID schema.
          id: (item.id as string) ?? `99999999-9999-4999-8999-${String(index).padStart(12, '0')}`,
          created_at: '2026-11-22T00:00:00.000Z',
          updated_at: '2026-11-22T00:00:00.000Z',
        };
        rows.push(row);
        return row;
      });
      return this.shape(inserted.map((row) => this.embed(row)));
    }
    if (this.op === 'update') {
      rows.filter((row) => this.matches(row)).forEach((row) => Object.assign(row, this.payload));
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      this.tables[this.table] = rows.filter((row) => !this.matches(row));
      return { data: null, error: null };
    }
    let result = rows.filter((row) => this.matches(row));
    for (const { column, ascending } of this.orderings) {
      result = [...result].sort((a, b) => {
        const left = a[column] as string;
        const right = b[column] as string;
        if (left === right) return 0;
        return ascending ? (left < right ? -1 : 1) : (left > right ? -1 : 1);
      });
    }
    return this.shape(result.map((row) => this.embed(row)));
  }

  private shape(result: Row[]): QueryResult {
    // Copies, like the JSON PostgREST returns: a fetched row must not
    // mutate when the service later updates the stored row.
    const copied = result.map((row) => ({ ...row }));
    if (this.mode === 'single') {
      if (copied.length === 0) {
        return { data: null, error: { message: 'No rows found', code: 'PGRST116' } };
      }
      return { data: copied[0], error: null };
    }
    if (this.mode === 'maybeSingle') {
      return { data: copied[0] ?? null, error: null };
    }
    return { data: copied, error: null };
  }
}

function goalRow(overrides: Partial<Row> = {}): Row {
  return {
    id: GOAL_ID,
    user_id: USER_ID,
    title: 'Learn Spanish',
    description: '',
    category: 'personal_development',
    priority: 'high',
    status: 'active',
    start_date: null,
    target_date: null,
    progress: 50,
    manual_progress: 50,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function milestoneRow(overrides: Partial<Row> = {}): Row {
  return {
    id: MILESTONE_A,
    user_id: USER_ID,
    goal_id: GOAL_ID,
    title: 'Finish A1',
    completed: true,
    due_date: null,
    position: 1,
    created_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    goals: [
      goalRow({ id: GOAL_ID, title: 'Mine, older', created_at: '2026-11-20T00:00:00.000Z' }),
      goalRow({
        id: OTHER_GOAL_ID,
        user_id: OTHER_USER_ID,
        title: 'Someone else’s',
        created_at: '2026-11-21T00:00:00.000Z',
      }),
      goalRow({
        id: '88888888-8888-4888-8888-888888888888',
        title: 'Mine, newer',
        progress: 0,
        created_at: '2026-11-22T00:00:00.000Z',
      }),
    ],
    goal_milestones: [
      milestoneRow({ id: MILESTONE_A, position: 2, completed: true }),
      milestoneRow({ id: MILESTONE_B, position: 1, completed: false }),
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchGoals', () => {
  it('returns only the current user’s goals, newest first, milestones in position order', async () => {
    const goals = await fetchGoals();
    expect(goals.map((g) => g.title)).toEqual(['Mine, newer', 'Mine, older']);
    const older = goals.find((g) => g.id === GOAL_ID)!;
    expect(older.milestones.map((m) => m.id)).toEqual([MILESTONE_B, MILESTONE_A]);
  });
});

describe('fetchGoal', () => {
  it('returns the goal with milestones, and null for missing or someone else’s goal', async () => {
    const goal = await fetchGoal(GOAL_ID);
    expect(goal?.title).toBe('Mine, older');
    expect(goal?.milestones).toHaveLength(2);
    expect(await fetchGoal(MISSING_ID)).toBeNull();
    expect(await fetchGoal(OTHER_GOAL_ID)).toBeNull();
  });
});

describe('createGoal', () => {
  const valid = {
    title: 'Run a marathon',
    description: '',
    category: 'health_fitness' as const,
    priority: 'medium' as const,
    status: 'active' as const,
    startDate: '2026-12-01',
    targetDate: '2027-06-01',
  };

  it('inserts the goal scoped to the current user with progress 0 and logs it', async () => {
    const goal = await createGoal(valid);
    expect(goal.title).toBe('Run a marathon');
    expect(goal.progress).toBe(0);
    const stored = tables.goals.find((row) => row.id === goal.id);
    expect(stored?.user_id).toBe(USER_ID);
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('goal_created');
  });

  it('rejects invalid input before touching the database', async () => {
    await expect(createGoal({ ...valid, title: '  ' })).rejects.toBeInstanceOf(ValidationError);
    await expect(createGoal({ ...valid, category: 'nope' as never })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      createGoal({ ...valid, startDate: '2027-01-01', targetDate: '2026-01-01' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(tables.goals).toHaveLength(3);
  });
});

describe('updateGoal', () => {
  it('throws NotFoundError for a missing id instead of silently succeeding', async () => {
    await expect(updateGoal(MISSING_ID, { title: 'Nope' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(updateGoal(OTHER_GOAL_ID, { title: 'Nope' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('completes the goal at 100% progress and logs it, and reopens it below 100%', async () => {
    // No milestones/tasks here: the manual value is the progress source,
    // so setting it to 100 completes the goal (milestones would win).
    tables.goal_milestones = [];
    await updateGoal(GOAL_ID, { progress: 100 });
    let stored = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(stored.progress).toBe(100);
    expect(stored.status).toBe('completed');
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('goal_completed');
    await updateGoal(GOAL_ID, { progress: 50 });
    stored = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(stored.status).toBe('active');
  });

  it('leaves an archived goal archived when its progress changes', async () => {
    tables.goals.find((row) => row.id === GOAL_ID)!.status = 'archived';
    await updateGoal(GOAL_ID, { progress: 100 });
    const stored = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(stored.status).toBe('archived');
  });

  it('rejects a target date before the start date', async () => {
    await expect(
      updateGoal(GOAL_ID, { startDate: '2026-12-01', targetDate: '2026-01-01' }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('deleteGoal', () => {
  it('throws NotFoundError for a missing id and deletes an existing one', async () => {
    await expect(deleteGoal(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
    await deleteGoal(GOAL_ID);
    expect(tables.goals.some((row) => row.id === GOAL_ID)).toBe(false);
  });
});

describe('createMilestone', () => {
  it('appends the milestone after the last position and recalculates progress', async () => {
    const milestone = await createMilestone({ goalId: GOAL_ID, title: 'Finish A2', dueDate: null });
    expect(milestone.position).toBe(3);
    const stored = tables.goal_milestones.find((row) => row.id === milestone.id);
    expect(stored?.user_id).toBe(USER_ID);
    // 1 of 3 milestones done now.
    const goal = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(goal.progress).toBe(33);
  });

  it('rejects milestones for a missing goal', async () => {
    await expect(
      createMilestone({ goalId: MISSING_ID, title: 'Nope', dueDate: null }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('updateMilestone', () => {
  it('completes the goal when the last milestone is checked off', async () => {
    await updateMilestone(MILESTONE_B, { completed: true });
    const goal = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(goal.progress).toBe(100);
    expect(goal.status).toBe('completed');
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('goal_completed');
  });

  it('throws NotFoundError for a missing milestone', async () => {
    await expect(updateMilestone(MISSING_ID, { completed: true })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe('deleteMilestone', () => {
  it('deletes the milestone and recalculates progress from the rest', async () => {
    await deleteMilestone(MILESTONE_B);
    expect(tables.goal_milestones.some((row) => row.id === MILESTONE_B)).toBe(false);
    // Only the completed milestone remains: 1 of 1.
    const goal = tables.goals.find((row) => row.id === GOAL_ID)!;
    expect(goal.progress).toBe(100);
    expect(goal.status).toBe('completed');
  });
});
