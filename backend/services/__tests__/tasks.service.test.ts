import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  createTask,
  deleteTask,
  fetchTask,
  fetchTasks,
  updateTask,
} from '../tasks.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const GOAL_ID = '33333333-3333-4333-8333-333333333333';
const TASK_ID = '44444444-4444-4444-8444-444444444444';
const PARENT_ID = '55555555-5555-4555-8555-555555555555';
const MISSING_ID = '66666666-6666-4666-8666-666666666666';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Minimal in-memory stand-in for the Supabase query builder. */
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

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'insert') {
      const payloads = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const inserted = payloads.map((item, index) => {
        const row: Row = {
          ...item,
          id: (item.id as string) ?? `fake-id-${index}`,
          created_at: '2026-11-22T00:00:00.000Z',
          updated_at: '2026-11-22T00:00:00.000Z',
        };
        rows.push(row);
        return row;
      });
      return this.shape(inserted);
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
    return this.shape(result);
  }

  private shape(result: Row[]): QueryResult {
    if (this.mode === 'single') {
      if (result.length === 0) {
        return { data: null, error: { message: 'No rows found', code: 'PGRST116' } };
      }
      return { data: result[0], error: null };
    }
    if (this.mode === 'maybeSingle') {
      return { data: result[0] ?? null, error: null };
    }
    return { data: result, error: null };
  }
}

function taskRow(overrides: Partial<Row> = {}): Row {
  return {
    id: TASK_ID,
    user_id: USER_ID,
    title: 'A task',
    description: '',
    status: 'todo',
    priority: 'medium',
    category: 'General',
    due_date: null,
    due_time: null,
    goal_id: null,
    parent_task_id: null,
    completed_at: null,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    tasks: [
      taskRow({ id: TASK_ID, title: 'Mine, older', created_at: '2026-11-20T00:00:00.000Z' }),
      taskRow({ id: PARENT_ID, title: 'Mine, newer', created_at: '2026-11-21T00:00:00.000Z' }),
      taskRow({
        id: '77777777-7777-4777-8777-777777777777',
        user_id: OTHER_USER_ID,
        title: 'Someone else’s',
        created_at: '2026-11-22T00:00:00.000Z',
      }),
    ],
    goals: [
      {
        id: GOAL_ID,
        user_id: USER_ID,
        title: 'Graduate',
        description: '',
        category: 'academic',
        priority: 'high',
        status: 'active',
        start_date: null,
        target_date: null,
        progress: 0,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('updateTask status taxonomy (D4)', () => {
  it('clears completedAt when a completed task is cancelled', async () => {
    tables.tasks
      .find((row) => row.id === TASK_ID)!
      .completed_at = '2026-11-21T00:00:00.000Z';
    await updateTask(TASK_ID, { status: 'cancelled' });
    const row = tables.tasks.find((r) => r.id === TASK_ID)!;
    expect(row.status).toBe('cancelled');
    expect(row.completed_at).toBeNull();
  });

  it('accepts the new goal statuses through updateGoal too', async () => {
    // Imported lazily to keep this file's import list untouched.
    const { updateGoal } = await import('../goals.service');
    await updateGoal(GOAL_ID, { status: 'on_hold' });
    expect(tables.goals.find((r) => r.id === GOAL_ID)!.status).toBe('on_hold');
  });
});

describe('fetchTasks', () => {
  it('returns only the current user’s tasks, newest first', async () => {
    const tasks = await fetchTasks();
    expect(tasks.map((t) => t.title)).toEqual(['Mine, newer', 'Mine, older']);
  });
});

describe('fetchTask', () => {
  it('returns the task when it exists and null when it does not', async () => {
    expect((await fetchTask(TASK_ID))?.title).toBe('Mine, older');
    expect(await fetchTask(MISSING_ID)).toBeNull();
  });
});

describe('createTask', () => {
  const valid = {
    title: 'New task',
    description: '',
    status: 'todo' as const,
    priority: 'high' as const,
    category: 'Study',
    dueDate: '2026-11-30',
    dueTime: null,
    goalId: GOAL_ID,
  };

  it('inserts the task scoped to the current user', async () => {
    const task = await createTask(valid);
    expect(task.title).toBe('New task');
    expect(task.goalId).toBe(GOAL_ID);
    const stored = tables.tasks.find((row) => row.id === task.id);
    expect(stored?.user_id).toBe(USER_ID);
  });

  it('rejects invalid input before touching the database', async () => {
    await expect(createTask({ ...valid, title: '  ' })).rejects.toBeInstanceOf(ValidationError);
    await expect(createTask({ ...valid, dueDate: '30-11-2026' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(tables.tasks).toHaveLength(3);
  });

  it('rejects dangling goal and parent links', async () => {
    await expect(createTask({ ...valid, goalId: MISSING_ID })).rejects.toBeInstanceOf(NotFoundError);
    await expect(createTask({ ...valid, parentTaskId: MISSING_ID })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe('updateTask', () => {
  it('throws NotFoundError for a missing id instead of silently succeeding', async () => {
    await expect(updateTask(MISSING_ID, { title: 'Nope' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('marks completed_at and logs the completion when a task is done', async () => {
    await updateTask(TASK_ID, { status: 'completed' });
    const stored = tables.tasks.find((row) => row.id === TASK_ID);
    expect(stored?.status).toBe('completed');
    expect(stored?.completed_at).not.toBeNull();
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('task_completed');
  });

  it('rejects a task becoming its own parent', async () => {
    await expect(updateTask(TASK_ID, { parentTaskId: TASK_ID })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('rejects a circular subtask chain', async () => {
    tables.tasks.find((row) => row.id === PARENT_ID)!.parent_task_id = TASK_ID;
    await expect(updateTask(TASK_ID, { parentTaskId: PARENT_ID })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });
});

describe('deleteTask', () => {
  it('throws NotFoundError for a missing id and deletes an existing one', async () => {
    await expect(deleteTask(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
    await deleteTask(TASK_ID);
    expect(tables.tasks.some((row) => row.id === TASK_ID)).toBe(false);
  });
});
