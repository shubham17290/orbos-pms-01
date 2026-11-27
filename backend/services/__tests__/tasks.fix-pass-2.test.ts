import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { createTask } from '../tasks.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Minimal Supabase stand-in: only what createTask touches. */
class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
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

  order(): this {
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
          id: (item.id as string) ?? `99999999-9999-4999-8999-${String(rows.length + index).padStart(12, '0')}`,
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
    return this.shape(rows.filter((row) => this.matches(row)));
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

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = { tasks: [], goals: [], activity_logs: [] };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

const base = {
  title: 'New task',
  description: '',
  priority: 'high' as const,
  category: 'Study',
  dueDate: '2026-11-30',
  dueTime: null,
  goalId: null,
};

describe('task_created logging (L1)', () => {
  it('logs task_created when a task is created', async () => {
    const task = await createTask({ ...base, status: 'todo' as const });
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('task_created');
    expect(tables.activity_logs[0].entity_id).toBe(task.id);
  });

  it('logs both task_created and task_completed when created already completed', async () => {
    await createTask({ ...base, status: 'completed' as const });
    expect(tables.activity_logs.map((row) => row.type)).toEqual([
      'task_created',
      'task_completed',
    ]);
  });
});
