import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UnauthenticatedError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { deleteAccountData, exportUserData } from '../account.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/**
 * Minimal in-memory stand-in for the Supabase query builder (same shape as
 * the goals test). Selecting from `goals` embeds the matching
 * `goal_milestones` rows and selecting from `routines` embeds the matching
 * `routine_activities` rows, the way PostgREST does.
 */
class FakeQuery {
  private op: 'select' | 'delete' = 'select';
  private filters: Array<{ column: string; value: unknown }> = [];
  private inFilters: Array<{ column: string; values: unknown[] }> = [];
  private orderings: Array<{ column: string; ascending: boolean }> = [];
  private mode: 'many' | 'maybeSingle' = 'many';

  constructor(
    private table: string,
    private tables: Record<string, Row[]>,
  ) {}

  select(): this {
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

  // Supports the batched habit-entries fetch (fetchHabitEntriesForHabits).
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

  private embed(row: Row): Row {
    if (this.table === 'goals') {
      return {
        ...row,
        // Copies, like the JSON PostgREST returns.
        goal_milestones: (this.tables.goal_milestones ?? [])
          .filter((m) => m.goal_id === row.id)
          .map((m) => ({ ...m })),
      };
    }
    if (this.table === 'routines') {
      return {
        ...row,
        routine_activities: (this.tables.routine_activities ?? [])
          .filter((a) => a.routine_id === row.id)
          .map((a) => ({ ...a })),
      };
    }
    return { ...row };
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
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
    const copied = result.map((row) => this.embed(row));
    if (this.mode === 'maybeSingle') {
      return { data: copied[0] ?? null, error: null };
    }
    return { data: copied, error: null };
  }
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    profiles: [
      {
        id: USER_ID,
        name: 'Ada',
        email: 'ada@example.com',
        bio: 'Tester',
        theme: 'dark',
        date_format: 'MMM d, yyyy',
        time_format: '12',
        week_starts_on: 1,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: OTHER_USER_ID,
        name: 'Grace',
        email: 'grace@example.com',
        bio: null,
        theme: 'system',
        date_format: 'yyyy-MM-dd',
        time_format: '24',
        week_starts_on: 0,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    goals: [
      {
        id: '33333333-3333-4333-8333-333333333333',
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
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        user_id: OTHER_USER_ID,
        title: 'Someone else’s goal',
        description: '',
        category: 'health_fitness',
        priority: 'low',
        status: 'active',
        start_date: null,
        target_date: null,
        progress: 0,
        manual_progress: 0,
        created_at: '2026-11-21T00:00:00.000Z',
        updated_at: '2026-11-21T00:00:00.000Z',
      },
    ],
    goal_milestones: [
      {
        id: '55555555-5555-4555-8555-555555555555',
        user_id: USER_ID,
        goal_id: '33333333-3333-4333-8333-333333333333',
        title: 'Finish A1',
        completed: true,
        due_date: null,
        position: 1,
        created_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: '66666666-6666-4666-8666-666666666666',
        user_id: OTHER_USER_ID,
        goal_id: '44444444-4444-4444-8444-444444444444',
        title: 'Not mine',
        completed: false,
        due_date: null,
        position: 1,
        created_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    tasks: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        user_id: USER_ID,
        title: 'Buy milk',
        description: '',
        status: 'pending',
        priority: 'medium',
        category: 'Personal',
        due_date: '2026-11-27',
        due_time: null,
        goal_id: null,
        parent_task_id: null,
        completed_at: null,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: '88888888-8888-4888-8888-888888888888',
        user_id: OTHER_USER_ID,
        title: 'Someone else’s task',
        description: '',
        status: 'pending',
        priority: 'low',
        category: 'Personal',
        due_date: null,
        due_time: null,
        goal_id: null,
        parent_task_id: null,
        completed_at: null,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    habits: [
      {
        id: '99999999-9999-4999-8999-999999999999',
        user_id: USER_ID,
        name: 'Read',
        description: '',
        category: 'Learning',
        frequency: 'daily',
        target_days: [1, 2, 3, 4, 5],
        start_date: '2026-11-01',
        reminder_preference: false,
        active: true,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        user_id: OTHER_USER_ID,
        name: 'Someone else’s habit',
        description: '',
        category: 'Health',
        frequency: 'daily',
        target_days: [],
        start_date: '2026-11-01',
        reminder_preference: false,
        active: true,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    habit_entries: [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        user_id: USER_ID,
        habit_id: '99999999-9999-4999-8999-999999999999',
        date: '2026-11-26',
        completed: true,
        created_at: '2026-11-26T00:00:00.000Z',
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        user_id: USER_ID,
        habit_id: '99999999-9999-4999-8999-999999999999',
        date: '2026-11-25',
        completed: true,
        created_at: '2026-11-25T00:00:00.000Z',
      },
      {
        id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        user_id: OTHER_USER_ID,
        habit_id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        date: '2026-11-26',
        completed: true,
        created_at: '2026-11-26T00:00:00.000Z',
      },
    ],
    routines: [
      {
        id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        user_id: USER_ID,
        name: 'Morning',
        description: '',
        active: true,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        user_id: OTHER_USER_ID,
        name: 'Someone else’s routine',
        description: '',
        active: true,
        created_at: '2026-11-20T00:00:00.000Z',
        updated_at: '2026-11-20T00:00:00.000Z',
      },
    ],
    routine_activities: [
      {
        id: '11111111-2222-4333-8444-111111111111',
        user_id: USER_ID,
        routine_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        title: 'Stretch',
        duration_minutes: 10,
        order: 1,
      },
      {
        id: '22222222-3333-4444-8555-222222222222',
        user_id: OTHER_USER_ID,
        routine_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        title: 'Not mine',
        duration_minutes: 5,
        order: 1,
      },
    ],
    activity_logs: [
      {
        id: '33333333-4444-4555-8666-333333333333',
        user_id: USER_ID,
        type: 'goal_created',
        entity_type: 'goal',
        entity_id: '33333333-3333-4333-8333-333333333333',
        title: 'Created goal "Learn Spanish"',
        description: null,
        created_at: '2026-11-20T00:00:00.000Z',
      },
      {
        id: '44444444-5555-4666-8777-444444444444',
        user_id: OTHER_USER_ID,
        type: 'goal_created',
        entity_type: 'goal',
        entity_id: '44444444-4444-4444-8444-444444444444',
        title: 'Created goal "Someone else’s goal"',
        description: null,
        created_at: '2026-11-21T00:00:00.000Z',
      },
    ],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('exportUserData', () => {
  it('exports all 9 tables scoped to the signed-in user only', async () => {
    const data = await exportUserData();
    expect(data.exportedAt).toBeTruthy();
    expect(data.profiles.map((p) => p.id)).toEqual([USER_ID]);
    expect(data.profiles[0].name).toBe('Ada');
    expect(data.goals.map((g) => g.title)).toEqual(['Learn Spanish']);
    expect(data.goal_milestones.map((m) => m.title)).toEqual(['Finish A1']);
    expect(data.tasks.map((t) => t.title)).toEqual(['Buy milk']);
    expect(data.habits.map((h) => h.name)).toEqual(['Read']);
    expect(data.habit_entries.map((e) => e.date)).toEqual(['2026-11-25', '2026-11-26']);
    expect(data.routines.map((r) => r.name)).toEqual(['Morning']);
    expect(data.routine_activities.map((a) => a.title)).toEqual(['Stretch']);
    expect(data.activity_logs.map((a) => a.title)).toEqual(['Created goal "Learn Spanish"']);
    // No other user's row leaks into any table.
    expect(JSON.stringify(data)).not.toContain('Someone else');
    expect(JSON.stringify(data)).not.toContain(OTHER_USER_ID);
  });

  it('throws UnauthenticatedError when nobody is signed in', async () => {
    vi.mocked(requireUserId).mockRejectedValue(new UnauthenticatedError());
    await expect(exportUserData()).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});

describe('deleteAccountData', () => {
  it('deletes only the signed-in user’s rows from all 9 tables', async () => {
    await deleteAccountData();
    expect(tables.profiles.map((p) => p.id)).toEqual([OTHER_USER_ID]);
    expect(tables.goals).toHaveLength(1);
    expect(tables.goals[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.goal_milestones).toHaveLength(1);
    expect(tables.goal_milestones[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.tasks).toHaveLength(1);
    expect(tables.tasks[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.habits).toHaveLength(1);
    expect(tables.habits[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.habit_entries).toHaveLength(1);
    expect(tables.habit_entries[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.routines).toHaveLength(1);
    expect(tables.routines[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.routine_activities).toHaveLength(1);
    expect(tables.routine_activities[0].user_id).toBe(OTHER_USER_ID);
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].user_id).toBe(OTHER_USER_ID);
  });

  it('throws UnauthenticatedError and deletes nothing when nobody is signed in', async () => {
    vi.mocked(requireUserId).mockRejectedValue(new UnauthenticatedError());
    await expect(deleteAccountData()).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(tables.profiles).toHaveLength(2);
    expect(tables.goals).toHaveLength(2);
    expect(tables.tasks).toHaveLength(2);
    expect(tables.habits).toHaveLength(2);
    expect(tables.habit_entries).toHaveLength(3);
    expect(tables.routines).toHaveLength(2);
    expect(tables.routine_activities).toHaveLength(2);
    expect(tables.activity_logs).toHaveLength(2);
  });
});
