import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { createHabit, toggleHabitEntry, updateHabit } from '../habits.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const HABIT_ID = '33333333-3333-4333-8333-333333333333';
const WEEKLY_ID = '44444444-4444-4444-8444-444444444444';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Same in-memory Supabase stand-in as habits.service.test.ts. */
class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private payload: Row | Row[] | null = null;
  private conflictColumns: string[] = [];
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

  upsert(payload: Row, options: { onConflict: string }): this {
    this.op = 'upsert';
    this.payload = payload;
    this.conflictColumns = options.onConflict.split(',');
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
          id: (item.id as string) ?? `99999999-9999-4999-8999-${String(index).padStart(12, '0')}`,
          created_at: '2026-11-22T00:00:00.000Z',
          updated_at: '2026-11-22T00:00:00.000Z',
        };
        rows.push(row);
        return row;
      });
      return this.shape(inserted);
    }
    if (this.op === 'upsert') {
      const item = this.payload as Row;
      const existing = rows.find((row) =>
        this.conflictColumns.every((column) => row[column] === item[column]),
      );
      if (existing) {
        Object.assign(existing, item);
        return this.shape([existing]);
      }
      const row: Row = {
        ...item,
        id: `99999999-9999-4999-8999-${String(rows.length).padStart(12, '0')}`,
        created_at: '2026-11-22T00:00:00.000Z',
        updated_at: '2026-11-22T00:00:00.000Z',
      };
      rows.push(row);
      return this.shape([row]);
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

function habitRow(overrides: Partial<Row> = {}): Row {
  return {
    id: HABIT_ID,
    user_id: USER_ID,
    name: 'Read',
    description: '',
    category: 'Learning',
    frequency: 'daily',
    target_days: [],
    start_date: '2026-11-01',
    reminder_preference: false,
    active: true,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    habits: [
      habitRow(),
      habitRow({ id: WEEKLY_ID, name: 'Gym', frequency: 'weekly', target_days: [1, 3] }),
    ],
    habit_entries: [],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

function habitLogs(): Row[] {
  return tables.activity_logs.filter((row) => row.type === 'habit_completed');
}

describe('weekly habit target days (M4)', () => {
  const base = {
    name: 'Gym',
    description: '',
    category: 'Health',
    frequency: 'weekly' as const,
    startDate: '2026-11-22',
    reminderPreference: false,
  };

  it('rejects a weekly habit with no target days, accepts one with days', async () => {
    await expect(createHabit({ ...base, targetDays: [] })).rejects.toBeInstanceOf(ValidationError);
    const habit = await createHabit({ ...base, targetDays: [1] });
    expect(habit.targetDays).toEqual([1]);
  });

  it('still allows a daily habit with no target days', async () => {
    const habit = await createHabit({ ...base, frequency: 'daily', targetDays: [] });
    expect(habit.frequency).toBe('daily');
  });

  it('rejects clearing the target days of a weekly habit on update', async () => {
    await expect(updateHabit(WEEKLY_ID, { targetDays: [] })).rejects.toBeInstanceOf(
      ValidationError,
    );
    const stored = tables.habits.find((row) => row.id === WEEKLY_ID)!;
    expect(stored.target_days).toEqual([1, 3]);
  });

  it('rejects switching a habit to weekly without target days', async () => {
    await expect(updateHabit(HABIT_ID, { frequency: 'weekly' })).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      updateHabit(HABIT_ID, { frequency: 'weekly', targetDays: [5] }),
    ).resolves.toBeUndefined();
  });

  it('allows changing the target days of a weekly habit to a non-empty set', async () => {
    await updateHabit(WEEKLY_ID, { targetDays: [0, 6] });
    const stored = tables.habits.find((row) => row.id === WEEKLY_ID)!;
    expect(stored.target_days).toEqual([0, 6]);
  });
});

describe('habit_completed logging (L2)', () => {
  it('logs once on the incomplete -> complete transition, not on re-toggles', async () => {
    await toggleHabitEntry(HABIT_ID, '2026-11-23', true);
    expect(habitLogs()).toHaveLength(1);

    // Re-toggling an already-completed entry must not log a duplicate.
    await toggleHabitEntry(HABIT_ID, '2026-11-23', true);
    expect(habitLogs()).toHaveLength(1);

    // Un-completing logs nothing, and completing again is a new transition.
    await toggleHabitEntry(HABIT_ID, '2026-11-23', false);
    expect(habitLogs()).toHaveLength(1);
    await toggleHabitEntry(HABIT_ID, '2026-11-23', true);
    expect(habitLogs()).toHaveLength(2);
  });
});
