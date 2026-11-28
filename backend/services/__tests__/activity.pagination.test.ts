import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { fetchActivities } from '../activity.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** FakeQuery with `.range()` support, recording every filter/range applied. */
const builtQueries: FakeQuery[] = [];

class FakeQuery {
  private filters: Array<{ column: string; value: unknown }> = [];
  private orderings: Array<{ column: string; ascending: boolean }> = [];
  private rangeValue: [number, number] | null = null;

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

  order(column: string, options: { ascending: boolean }): this {
    this.orderings.push({ column, ascending: options.ascending });
    return this;
  }

  range(from: number, to: number): this {
    this.rangeValue = [from, to];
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
    let result = rows.filter((row) => this.matches(row));
    for (const { column, ascending } of this.orderings) {
      result = [...result].sort((a, b) => {
        const left = a[column] as string;
        const right = b[column] as string;
        if (left === right) return 0;
        return ascending ? (left < right ? -1 : 1) : (left > right ? -1 : 1);
      });
    }
    if (this.rangeValue) {
      const [from, to] = this.rangeValue;
      result = result.slice(from, to + 1);
    }
    return { data: result, error: null };
  }

  getFilters(): Array<{ column: string; value: unknown }> {
    return this.filters;
  }

  getRange(): [number, number] | null {
    return this.rangeValue;
  }
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  builtQueries.length = 0;
  // 250 logs: newest first by created_at, alternating types.
  tables = {
    activity_logs: Array.from({ length: 250 }, (_, i) => ({
      id: `77777777-7777-4777-8777-${String(i).padStart(12, '0')}`,
      user_id: USER_ID,
      type: i % 2 === 0 ? 'task_completed' : 'goal_created',
      entity_type: 'task',
      entity_id: '33333333-3333-4333-8333-333333333333',
      title: `Log ${250 - i}`,
      description: null,
      created_at: `2026-11-${String((i % 28) + 1).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00:00.000Z`,
    })),
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchActivities pagination', () => {
  it('initial load requests .range(0, 99) and returns the first page only', async () => {
    const logs = await fetchActivities({ limit: 100 });
    expect(logs).toHaveLength(100);
    expect(builtQueries).toHaveLength(1);
    expect(builtQueries[0].getRange()).toEqual([0, 99]);
  });

  it('applies the server-side type filter with .eq(type) on a filtered load', async () => {
    const logs = await fetchActivities({ type: 'task_completed', limit: 100 });
    expect(logs).toHaveLength(100);
    expect(logs.every((l) => l.type === 'task_completed')).toBe(true);
    expect(builtQueries[0].getFilters()).toContainEqual({ column: 'type', value: 'task_completed' });
    expect(builtQueries[0].getRange()).toEqual([0, 99]);
  });

  it('"Load more" requests the next page with .range(100, 199)', async () => {
    const page1 = await fetchActivities({ from: 0, limit: 100 });
    const page2 = await fetchActivities({ from: 100, limit: 100 });
    expect(page1).toHaveLength(100);
    expect(page2).toHaveLength(100);
    expect(builtQueries[0].getRange()).toEqual([0, 99]);
    expect(builtQueries[1].getRange()).toEqual([100, 199]);
    // No row appears on both pages.
    const ids1 = new Set(page1.map((l) => l.id));
    expect(page2.every((l) => !ids1.has(l.id))).toBe(true);
  });

  it('the uncapped call (export backup) sends no .range() and returns everything', async () => {
    const logs = await fetchActivities();
    expect(logs).toHaveLength(250);
    expect(builtQueries[0].getRange()).toBeNull();
  });
});
