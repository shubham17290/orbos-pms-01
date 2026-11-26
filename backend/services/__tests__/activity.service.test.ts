import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { addActivityLog, fetchActivities, logActivityBestEffort } from '../activity.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const ENTITY_ID = '33333333-3333-4333-8333-333333333333';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Minimal in-memory stand-in for the Supabase query builder (same shape as the tasks/habits tests). */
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
          // A real UUID: service code validates ids against the UUID schema.
          id: (item.id as string) ?? `99999999-9999-4999-8999-${String(index).padStart(12, '0')}`,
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

function logRow(overrides: Partial<Row> = {}): Row {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    user_id: USER_ID,
    type: 'goal_created',
    entity_type: 'goal',
    entity_id: ENTITY_ID,
    title: 'Created goal "Learn Spanish"',
    description: null,
    created_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    activity_logs: [
      logRow({ id: '44444444-4444-4444-8444-444444444444', created_at: '2026-11-20T00:00:00.000Z' }),
      logRow({
        id: '55555555-5555-4555-8555-555555555555',
        user_id: OTHER_USER_ID,
        title: 'Someone else’s log',
        created_at: '2026-11-21T00:00:00.000Z',
      }),
      logRow({
        id: '66666666-6666-4666-8666-666666666666',
        type: 'task_completed',
        title: 'Completed task "Read"',
        created_at: '2026-11-22T00:00:00.000Z',
      }),
    ],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchActivities', () => {
  it('returns only the current user’s logs, newest first', async () => {
    const logs = await fetchActivities();
    expect(logs.map((l) => l.title)).toEqual(['Completed task "Read"', 'Created goal "Learn Spanish"']);
  });
});

describe('addActivityLog', () => {
  it('inserts the log scoped to the current user', async () => {
    const log = await addActivityLog({
      type: 'habit_completed',
      entityType: 'habit',
      entityId: ENTITY_ID,
      title: 'Completed habit "Meditate"',
      description: null,
    });
    expect(log.type).toBe('habit_completed');
    const stored = tables.activity_logs.find((row) => row.id === log.id);
    expect(stored?.user_id).toBe(USER_ID);
    expect(stored?.entity_type).toBe('habit');
  });

  it('rejects invalid log input before touching the database', async () => {
    await expect(
      addActivityLog({
        type: 'nope' as never,
        entityType: 'goal',
        entityId: ENTITY_ID,
        title: 'Bad type',
        description: null,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      addActivityLog({
        type: 'goal_created',
        entityType: 'goal',
        entityId: 'not-a-uuid',
        title: 'Bad entity id',
        description: null,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(tables.activity_logs).toHaveLength(3);
  });
});

describe('logActivityBestEffort', () => {
  it('logs the entry when the database is healthy', async () => {
    await logActivityBestEffort({
      type: 'routine_completed',
      entityType: 'routine',
      entityId: ENTITY_ID,
      title: 'Completed routine "Morning routine"',
      description: null,
    });
    expect(tables.activity_logs).toHaveLength(4);
  });

  it('never throws when the log insert fails', async () => {
    vi.mocked(getSupabase).mockReturnValue({
      from: () => {
        throw new Error('database is down');
      },
    } as unknown as SupabaseClient);
    await expect(
      logActivityBestEffort({
        type: 'goal_created',
        entityType: 'goal',
        entityId: ENTITY_ID,
        title: 'Created goal "X"',
        description: null,
      }),
    ).resolves.toBeUndefined();
  });
});
