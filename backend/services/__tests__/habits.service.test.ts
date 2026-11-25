import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  computeStreak,
  createHabit,
  deleteHabit,
  fetchHabitEntries,
  fetchHabits,
  getHabitEntry,
  toggleHabitEntry,
  updateHabit,
} from '../habits.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const HABIT_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_HABIT_ID = '44444444-4444-4444-8444-444444444444';
const MISSING_ID = '55555555-5555-4555-8555-555555555555';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Minimal in-memory stand-in for the Supabase query builder (same shape as the tasks tests). */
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
    reminder_preference: true,
    active: true,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function entryRow(overrides: Partial<Row> = {}): Row {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    user_id: USER_ID,
    habit_id: HABIT_ID,
    date: '2026-11-22',
    completed: true,
    created_at: '2026-11-22T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    habits: [
      habitRow(),
      habitRow({
        id: OTHER_HABIT_ID,
        user_id: OTHER_USER_ID,
        name: 'Someone else’s',
      }),
    ],
    habit_entries: [
      entryRow({ id: '66666666-6666-4666-8666-666666666666', date: '2026-11-20' }),
      entryRow({ id: '77777777-7777-4777-8777-777777777777', date: '2026-11-21' }),
      entryRow({ id: '88888888-8888-4888-8888-888888888888', date: '2026-11-22' }),
      entryRow({
        id: '99999999-9999-4999-8999-999999999999',
        habit_id: OTHER_HABIT_ID,
        user_id: OTHER_USER_ID,
        date: '2026-11-22',
      }),
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchHabits', () => {
  it('returns only the current user’s habits', async () => {
    const habits = await fetchHabits();
    expect(habits.map((h) => h.name)).toEqual(['Read']);
  });
});

describe('fetchHabitEntries', () => {
  it('returns only the habit’s entries for the current user, oldest first', async () => {
    const entries = await fetchHabitEntries(HABIT_ID);
    expect(entries.map((e) => e.date)).toEqual(['2026-11-20', '2026-11-21', '2026-11-22']);
    expect(entries.every((e) => e.completed)).toBe(true);
  });

  it('throws NotFoundError for a habit that does not exist or belongs to someone else', async () => {
    await expect(fetchHabitEntries(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
    await expect(fetchHabitEntries(OTHER_HABIT_ID)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('getHabitEntry', () => {
  it('returns the entry for the date and null when there is none', async () => {
    expect((await getHabitEntry(HABIT_ID, '2026-11-21'))?.completed).toBe(true);
    expect(await getHabitEntry(HABIT_ID, '2026-11-23')).toBeNull();
  });
});

describe('toggleHabitEntry', () => {
  it('creates the entry on first toggle and updates it on the second (upsert)', async () => {
    const created = await toggleHabitEntry(HABIT_ID, '2026-11-23', true);
    expect(created.completed).toBe(true);
    expect(created.date).toBe('2026-11-23');

    const updated = await toggleHabitEntry(HABIT_ID, '2026-11-23', false);
    expect(updated.completed).toBe(false);

    const entries = await fetchHabitEntries(HABIT_ID);
    expect(entries.filter((e) => e.date === '2026-11-23')).toHaveLength(1);
  });

  it('throws NotFoundError for a missing habit', async () => {
    await expect(toggleHabitEntry(MISSING_ID, '2026-11-23', true)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('createHabit / updateHabit / deleteHabit', () => {
  it('creates a habit and then updates its name', async () => {
    const created = await createHabit({
      name: 'Meditate',
      description: '',
      category: 'Health',
      frequency: 'daily',
      targetDays: [],
      startDate: '2026-11-22',
      reminderPreference: false,
    });
    expect(created.name).toBe('Meditate');

    await updateHabit(created.id, { name: 'Meditate daily' });
    const habits = await fetchHabits();
    expect(habits.map((h) => h.name)).toContain('Meditate daily');
  });

  it('deletes a habit', async () => {
    await deleteHabit(HABIT_ID);
    expect(await fetchHabits()).toHaveLength(0);
  });
});

describe('computeStreak (service wiring)', () => {
  it('counts the current streak from the habit’s entries', async () => {
    const habits = await fetchHabits();
    const entries = await fetchHabitEntries(HABIT_ID);
    // 2026-11-20, 21, 22 are three consecutive completed days.
    const streak = await computeStreak(habits[0], entries, '2026-11-22');
    expect(streak.current).toBe(3);
    expect(streak.longest).toBe(3);
  });
});
