import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { updateTask } from '../tasks.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));
vi.mock('../activity.service', () => ({ logActivityBestEffort: vi.fn().mockResolvedValue(undefined) }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const TASK_ID = '22222222-2222-4222-8222-222222222222';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string } | null };

/** Minimal insert/update-capable fake: updateTask updates the row, the
 * recurring spawn inserts a new one. */
class FakeQuery {
  private payload: Row | null = null;
  private op: 'select' | 'insert' | 'update' = 'select';
  private mode: 'many' | 'single' = 'many';
  private counter = 0;
  private filters: Array<{ column: string; value: unknown }> = [];

  constructor(
    private table: string,
    private tables: Record<string, Row[]>,
  ) {}

  select(): this {
    return this;
  }

  insert(payload: Row): this {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.op = 'update';
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  maybeSingle(): this {
    this.mode = 'single';
    return this;
  }

  single(): this {
    this.mode = 'single';
    return this;
  }

  then(onFulfilled: (value: QueryResult) => unknown, onRejected?: (reason: unknown) => unknown): unknown {
    return Promise.resolve(this.execute()).then(onFulfilled, onRejected);
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => row[filter.column] === filter.value);
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'insert') {
      const row: Row = {
        ...this.payload,
        id: `spawned-${(this.counter += 1)}`,
        created_at: '2026-12-04T00:00:00.000Z',
        updated_at: '2026-12-04T00:00:00.000Z',
      };
      rows.push(row);
      return this.mode === 'single' ? { data: row, error: null } : { data: row, error: null };
    }
    const matching = rows.filter((row) => this.matches(row));
    if (this.op === 'update') {
      matching.forEach((row) => Object.assign(row, this.payload));
      return this.mode === 'single' ? { data: matching[0], error: null } : { data: null, error: null };
    }
    return this.mode === 'single' ? { data: matching[0], error: null } : { data: matching, error: null };
  }
}

let tables: Record<string, Row[]>;

function recurringTask(): Row {
  return {
    id: TASK_ID,
    user_id: USER_ID,
    title: 'Review flashcards',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'Study',
    due_date: '2026-12-04',
    due_time: null,
    goal_id: null,
    parent_task_id: null,
    recurrence: 'daily',
    completed_at: null,
    created_at: '2026-12-03T00:00:00.000Z',
    updated_at: '2026-12-03T00:00:00.000Z',
  };
}

beforeEach(() => {
  tables = { tasks: [recurringTask()], goals: [], activity_logs: [] };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('recurring tasks (Phase 03 remainder, spec Module 5)', () => {
  it('completing a recurring task spawns the next occurrence with an advanced due date', async () => {
    await updateTask(TASK_ID, { status: 'completed' });
    expect(tables.tasks).toHaveLength(2);
    const spawned = tables.tasks[1];
    expect(spawned.status).toBe('todo');
    expect(spawned.due_date).toBe('2026-12-05'); // daily +1
    expect(spawned.recurrence).toBe('daily');
    expect(spawned.title).toBe('Review flashcards');
    expect(spawned.completed_at).toBeNull();
    // The completed task keeps its rule (the chain continues).
    expect(tables.tasks[0].status).toBe('completed');
    expect(tables.tasks[0].recurrence).toBe('daily');
  });

  it('weekly and monthly rules advance by 7 days / one month', async () => {
    tables.tasks = [recurringTask(), { ...recurringTask(), id: '33333333-3333-4333-8333-333333333333', recurrence: 'weekly', due_date: '2026-12-04' }, { ...recurringTask(), id: '44444444-4444-4444-8444-444444444444', recurrence: 'monthly', due_date: '2026-01-31' }];
    await updateTask(TASK_ID, { status: 'completed' });
    await updateTask('33333333-3333-4333-8333-333333333333', { status: 'completed' });
    await updateTask('44444444-4444-4444-8444-444444444444', { status: 'completed' });
    const spawned = tables.tasks.filter((t) => String(t.id).startsWith('spawned-'));
    expect(spawned.map((t) => t.due_date)).toEqual(['2026-12-05', '2026-12-11', '2026-02-28']);
  });

  it('does not spawn for one-off tasks', async () => {
    tables.tasks = [recurringTask(), { ...recurringTask(), id: '33333333-3333-4333-8333-333333333333', recurrence: null }];
    await updateTask('33333333-3333-4333-8333-333333333333', { status: 'completed' });
    expect(tables.tasks).toHaveLength(2); // only the completed one
  });

  it('does not spawn when the completion is undone', async () => {
    tables.tasks[0].status = 'completed';
    await updateTask(TASK_ID, { status: 'todo' });
    expect(tables.tasks).toHaveLength(1);
    expect(tables.tasks[0].completed_at).toBeNull();
  });

  it('changing the rule without completing spawns nothing', async () => {
    await updateTask(TASK_ID, { recurrence: 'weekly' });
    expect(tables.tasks).toHaveLength(1);
    expect(tables.tasks[0].recurrence).toBe('weekly');
  });
});
