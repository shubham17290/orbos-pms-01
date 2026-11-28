import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  fetchHabitEntries,
  fetchHabitEntriesForHabits,
  fetchHabits,
} from '../habits.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const HABIT_IDS = [
  '33333333-3333-4333-8333-333333333333',
  '33333333-3333-4333-8333-333333333334',
  '33333333-3333-4333-8333-333333333335',
];

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** FakeQuery with `.in()` support, plus a record of every query built. */
const builtQueries: FakeQuery[] = [];

class FakeQuery {
  private op: 'select' = 'select';
  private filters: Array<{ column: string; value: unknown }> = [];
  private inFilters: Array<{ column: string; values: unknown[] }> = [];
  private orderings: Array<{ column: string; ascending: boolean }> = [];
  private mode: 'many' | 'maybeSingle' = 'many';

  constructor(
    public table: string,
    private tables: Record<string, Row[]>,
  ) {
    builtQueries.push(this);
  }

  select(): this {
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  in(column: string, values: unknown[]): this {
    this.inFilters.push({ column, values });
    return this;
  }

  order(column: string, options: { ascending: boolean }): this {
    this.orderings.push({ column, ascending: options.ascending });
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
    return (
      this.filters.every((filter) => row[filter.column] === filter.value) &&
      this.inFilters.every((filter) => filter.values.includes(row[filter.column]))
    );
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    let result = rows.filter((row) => this.matches(row));
    for (const { column, ascending } of this.orderings) {
      result = [...result].sort((a, b) => {
        const left = a[column] as string;
        const right = b[column] as string;
        if (left === right) return 0;
        return ascending ? (left < right ? -1 : 1) : (left > right ? -1 : 1);
      });
    }
    if (this.mode === 'maybeSingle') return { data: result[0] ?? null, error: null };
    return { data: result, error: null };
  }

  getFilters(): Array<{ column: string; value: unknown }> {
    return this.filters;
  }

  getInFilters(): Array<{ column: string; values: unknown[] }> {
    return this.inFilters;
  }
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  builtQueries.length = 0;
  vi.clearAllMocks();
  tables = {
    habits: HABIT_IDS.map((id, i) => ({
      id,
      user_id: USER_ID,
      name: `Habit ${i + 1}`,
      description: '',
      category: 'Learning',
      frequency: 'daily',
      target_days: [],
      start_date: '2026-11-01',
      reminder_preference: false,
      active: true,
      created_at: '2026-11-20T00:00:00.000Z',
      updated_at: '2026-11-20T00:00:00.000Z',
    })),
    habit_entries: [
      { id: '66666666-6666-4666-8666-666666666666', user_id: USER_ID, habit_id: HABIT_IDS[0], date: '2026-11-20', completed: true, created_at: '2026-11-20T00:00:00.000Z' },
      { id: '66666666-6666-4666-8666-666666666667', user_id: USER_ID, habit_id: HABIT_IDS[0], date: '2026-11-22', completed: true, created_at: '2026-11-22T00:00:00.000Z' },
      { id: '66666666-6666-4666-8666-666666666668', user_id: USER_ID, habit_id: HABIT_IDS[1], date: '2026-11-21', completed: false, created_at: '2026-11-21T00:00:00.000Z' },
      // Another user's entry for one of our habit ids must never leak in.
      { id: '66666666-6666-4666-8666-666666666669', user_id: OTHER_USER_ID, habit_id: HABIT_IDS[0], date: '2026-11-21', completed: true, created_at: '2026-11-21T00:00:00.000Z' },
    ],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchHabitEntriesForHabits (batched, N+1 fix)', () => {
  it('loads 3 habits with exactly 2 PostgREST calls: 1 habits + 1 habit_entries with .in()', async () => {
    const habits = await fetchHabits();
    expect(habits).toHaveLength(3);

    const grouped = await fetchHabitEntriesForHabits(habits.map((h) => h.id));

    // Exactly one query per table — the old code ran 1 + N habit_entries
    // queries (plus N existence checks) for the same load.
    expect(builtQueries.filter((q) => q.table === 'habits')).toHaveLength(1);
    const entryQueries = builtQueries.filter((q) => q.table === 'habit_entries');
    expect(entryQueries).toHaveLength(1);
    expect(entryQueries[0].getInFilters()).toEqual([{ column: 'habit_id', values: HABIT_IDS }]);
    expect(entryQueries[0].getFilters()).toContainEqual({ column: 'user_id', value: USER_ID });

    // Grouped entries are byte-identical to the old per-habit results.
    for (const habit of habits) {
      expect(grouped[habit.id]).toEqual(await fetchHabitEntries(habit.id));
    }
    expect(grouped[HABIT_IDS[0]].map((e) => e.date)).toEqual(['2026-11-20', '2026-11-22']);
    expect(grouped[HABIT_IDS[1]].map((e) => e.date)).toEqual(['2026-11-21']);
    // A habit with no entries still gets an (empty) group, so callers can
    // keep using `grouped[id] ?? []` unchanged.
    expect(grouped[HABIT_IDS[2]]).toEqual([]);
  });

  it('narrows the single query with .eq(date) when a date is given (Dashboard today view)', async () => {
    const grouped = await fetchHabitEntriesForHabits(HABIT_IDS, { date: '2026-11-22' });
    const entryQueries = builtQueries.filter((q) => q.table === 'habit_entries');
    expect(entryQueries).toHaveLength(1);
    expect(entryQueries[0].getFilters()).toContainEqual({ column: 'date', value: '2026-11-22' });
    expect(grouped[HABIT_IDS[0]].map((e) => e.date)).toEqual(['2026-11-22']);
    expect(grouped[HABIT_IDS[1]]).toEqual([]);
  });

  it('returns an empty map without querying when there are no habits', async () => {
    const grouped = await fetchHabitEntriesForHabits([]);
    expect(grouped).toEqual({});
    // No Supabase call at all: .in() with an empty array is an invalid filter.
    expect(vi.mocked(getSupabase).mock.calls).toHaveLength(0);
    expect(vi.mocked(requireUserId).mock.calls).toHaveLength(0);
  });
});
