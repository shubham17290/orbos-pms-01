import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  createGoal,
  createMilestone,
  deleteMilestone,
  fetchGoal,
  updateMilestone,
} from '../goals.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const GOAL_ID = '33333333-3333-4333-8333-333333333333';
const MILESTONE_A = '55555555-5555-4555-8555-555555555555';
const MILESTONE_B = '66666666-6666-4666-8666-666666666666';
const TASK_DONE = '99999999-9999-4999-8999-000000000001';
const TASK_TODO = '99999999-9999-4999-8999-000000000002';
const TASK_SUB = '99999999-9999-4999-8999-000000000003';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Same in-memory Supabase stand-in as goals.service.test.ts, plus a tasks table. */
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
          id: (item.id as string) ?? `99999999-9999-4999-8999-${String(rows.length + index).padStart(12, '0')}`,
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
    progress: 20,
    manual_progress: 20,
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

function taskRow(overrides: Partial<Row> = {}): Row {
  return {
    id: TASK_DONE,
    user_id: USER_ID,
    goal_id: GOAL_ID,
    parent_task_id: null,
    title: 'Do lesson 1',
    status: 'completed',
    created_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    goals: [goalRow()],
    goal_milestones: [
      milestoneRow({ id: MILESTONE_A, position: 1, completed: true }),
      milestoneRow({ id: MILESTONE_B, position: 2, completed: false }),
    ],
    // One completed + one open top-level linked task, plus a completed
    // subtask (must not count towards linked-task-%).
    tasks: [
      taskRow({ id: TASK_DONE, status: 'completed', parent_task_id: null }),
      taskRow({ id: TASK_TODO, status: 'todo', parent_task_id: null }),
      taskRow({ id: TASK_SUB, status: 'completed', parent_task_id: TASK_DONE }),
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

function storedGoal(): Row {
  return tables.goals.find((row) => row.id === GOAL_ID)!;
}

describe('recalcGoalProgress with the shared rule (M2)', () => {
  it('prefers milestones-% over linked-task-% when milestones exist', async () => {
    // 1 of 2 milestones done = 50%; linked tasks are also 1 of 2, but a
    // different split would show the difference — complete the open task
    // first so linked-task-% becomes 100% while milestones stay at 50%.
    tables.tasks.find((row) => row.id === TASK_TODO)!.status = 'completed';
    await updateMilestone(MILESTONE_B, { completed: false });
    // Toggling B to its current value does not recalc; flip it on and off.
    await updateMilestone(MILESTONE_B, { completed: true });
    expect(storedGoal().progress).toBe(100);
    await updateMilestone(MILESTONE_B, { completed: false });
    expect(storedGoal().progress).toBe(50);
    expect(storedGoal().status).toBe('active');
  });

  it('falls back to linked-task-% when the last milestone is deleted', async () => {
    await deleteMilestone(MILESTONE_A);
    // One milestone left (incomplete): 0%.
    expect(storedGoal().progress).toBe(0);
    await deleteMilestone(MILESTONE_B);
    // No milestones left: 1 of 2 top-level linked tasks done = 50%.
    // The completed subtask must not count (else it would be 67%).
    expect(storedGoal().progress).toBe(50);
    expect(storedGoal().status).toBe('active');
  });

  it('keeps manual progress when there are no milestones and no linked tasks', async () => {
    tables.tasks = [];
    await deleteMilestone(MILESTONE_A);
    await deleteMilestone(MILESTONE_B);
    expect(storedGoal().progress).toBe(20);
  });

  it('uses linked-task-% when a milestone is added to a milestone-less goal then removed', async () => {
    tables.goal_milestones = [];
    const added = await createMilestone({ goalId: GOAL_ID, title: 'Fresh', dueDate: null });
    // One incomplete milestone: 0%, even though linked tasks are at 50%.
    expect(storedGoal().progress).toBe(0);
    await deleteMilestone(added.id);
    expect(storedGoal().progress).toBe(50);
  });

  it('keeps user-managed statuses sticky (D4): on_hold is not flipped by progress', async () => {
    tables.goals[0].status = 'on_hold';
    await updateMilestone(MILESTONE_B, { completed: true });
    // Progress updates to 100%, but the user's parked status must stay.
    expect(storedGoal().progress).toBe(100);
    expect(storedGoal().status).toBe('on_hold');

    tables.goals[0].status = 'cancelled';
    await updateMilestone(MILESTONE_B, { completed: false });
    expect(storedGoal().progress).toBe(50);
    expect(storedGoal().status).toBe('cancelled');
  });

  it('excludes cancelled tasks from linked-task-% (D4)', async () => {
    // The open task is cancelled: the denominator drops to the single
    // completed task, so linked-task-% reads 100% instead of 50%.
    tables.tasks.find((row) => row.id === TASK_TODO)!.status = 'cancelled';
    tables.goal_milestones = [];
    // Trigger the recalc through the milestone add/remove path (the same
    // pattern as the test above): milestone source first, then tasks.
    const added = await createMilestone({ goalId: GOAL_ID, title: 'Fresh', dueDate: null });
    expect(storedGoal().progress).toBe(0);
    await deleteMilestone(added.id);
    expect(storedGoal().progress).toBe(100);
  });
});

describe('createGoal manual progress (M2)', () => {
  it('stores the supplied starting progress and defaults to 0', async () => {
    const withProgress = await createGoal({
      title: 'With progress',
      description: '',
      category: 'health_fitness',
      priority: 'medium',
      status: 'active',
      startDate: null,
      targetDate: null,
      progress: 40,
    });
    expect(withProgress.progress).toBe(40);
    const plain = await createGoal({
      title: 'Plain',
      description: '',
      category: 'health_fitness',
      priority: 'medium',
      status: 'active',
      startDate: null,
      targetDate: null,
    });
    expect(plain.progress).toBe(0);
    // fetchGoal maps the stored row the same way the UI reads it.
    expect((await fetchGoal(withProgress.id))?.progress).toBe(40);
  });
});
