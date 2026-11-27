import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  addRoutineActivity,
  createRoutine,
  deleteRoutine,
  deleteRoutineActivity,
  fetchRoutine,
  fetchRoutines,
  logRoutineCompletion,
  reorderRoutineActivities,
  updateRoutine,
  updateRoutineActivity,
} from '../routines.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const ROUTINE_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_ROUTINE_ID = '44444444-4444-4444-8444-444444444444';
const ACTIVITY_A = '55555555-5555-4555-8555-555555555555';
const ACTIVITY_B = '66666666-6666-4666-8666-666666666666';
const MISSING_ID = '77777777-7777-4777-8777-777777777777';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/**
 * Minimal in-memory stand-in for the Supabase query builder (same shape as
 * the tasks/habits tests). Selecting from `routines` embeds the matching
 * `routine_activities` rows, the way PostgREST does for
 * `select('*, routine_activities(*)')`.
 */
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
    if (this.table !== 'routines') return { ...row };
    return {
      ...row,
      // Copies, like the JSON PostgREST returns: a fetched row must not
      // mutate when the service later updates the stored row.
      routine_activities: (this.tables.routine_activities ?? [])
        .filter((a) => a.routine_id === row.id)
        .map((a) => ({ ...a })),
    };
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

function routineRow(overrides: Partial<Row> = {}): Row {
  return {
    id: ROUTINE_ID,
    user_id: USER_ID,
    name: 'Morning routine',
    description: '',
    active: true,
    created_at: '2026-11-20T00:00:00.000Z',
    updated_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function activityRow(overrides: Partial<Row> = {}): Row {
  return {
    id: ACTIVITY_A,
    user_id: USER_ID,
    routine_id: ROUTINE_ID,
    title: 'Meditate',
    duration_minutes: 10,
    order: 1,
    created_at: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    routines: [
      routineRow({ id: ROUTINE_ID, name: 'Mine, older', created_at: '2026-11-20T00:00:00.000Z' }),
      routineRow({
        id: OTHER_ROUTINE_ID,
        user_id: OTHER_USER_ID,
        name: 'Someone else’s',
        created_at: '2026-11-21T00:00:00.000Z',
      }),
      routineRow({
        id: '88888888-8888-4888-8888-888888888888',
        name: 'Mine, newer',
        created_at: '2026-11-22T00:00:00.000Z',
      }),
    ],
    routine_activities: [
      activityRow({ id: ACTIVITY_A, order: 2, title: 'Stretch' }),
      activityRow({ id: ACTIVITY_B, order: 1, title: 'Meditate' }),
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchRoutines', () => {
  it('returns only the current user’s routines, newest first, activities in order', async () => {
    const routines = await fetchRoutines();
    expect(routines.map((r) => r.name)).toEqual(['Mine, newer', 'Mine, older']);
    const older = routines.find((r) => r.id === ROUTINE_ID)!;
    expect(older.activities.map((a) => a.id)).toEqual([ACTIVITY_B, ACTIVITY_A]);
  });
});

describe('fetchRoutine', () => {
  it('returns the routine with activities, and null for missing or someone else’s routine', async () => {
    const routine = await fetchRoutine(ROUTINE_ID);
    expect(routine?.name).toBe('Mine, older');
    expect(routine?.activities).toHaveLength(2);
    expect(await fetchRoutine(MISSING_ID)).toBeNull();
    expect(await fetchRoutine(OTHER_ROUTINE_ID)).toBeNull();
  });
});

describe('createRoutine', () => {
  it('inserts the routine and its activities, ordered as given', async () => {
    const routine = await createRoutine({
      name: 'Evening routine',
      description: '',
      active: true,
      activities: [
        { title: 'Read', durationMinutes: 20 },
        { title: 'Journal', durationMinutes: 5 },
      ],
    });
    expect(routine.name).toBe('Evening routine');
    expect(routine.activities.map((a) => a.title)).toEqual(['Read', 'Journal']);
    expect(routine.activities.map((a) => a.order)).toEqual([1, 2]);
    const stored = tables.routines.find((row) => row.id === routine.id);
    expect(stored?.user_id).toBe(USER_ID);
    expect(
      tables.routine_activities.filter((row) => row.routine_id === routine.id),
    ).toHaveLength(2);
  });

  it('rejects invalid input before touching the database', async () => {
    await expect(
      createRoutine({
        name: '  ',
        description: '',
        active: true,
        activities: [{ title: 'Stretch', durationMinutes: 5 }],
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      createRoutine({
        name: 'Too long',
        description: '',
        active: true,
        activities: [{ title: 'X', durationMinutes: 2000 }],
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(tables.routines).toHaveLength(3);
  });
});

describe('updateRoutine', () => {
  it('throws NotFoundError for a missing id instead of silently succeeding', async () => {
    await expect(updateRoutine(MISSING_ID, { name: 'Nope' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('renames the routine without touching its activities', async () => {
    await updateRoutine(ROUTINE_ID, { name: 'Renamed' });
    const stored = tables.routines.find((row) => row.id === ROUTINE_ID)!;
    expect(stored.name).toBe('Renamed');
    expect(
      tables.routine_activities.filter((row) => row.routine_id === ROUTINE_ID),
    ).toHaveLength(2);
  });

  it('replaces the activity list when activities are supplied', async () => {
    await updateRoutine(ROUTINE_ID, {
      activities: [{ title: 'Only this one', durationMinutes: 15 }],
    });
    const remaining = tables.routine_activities.filter((row) => row.routine_id === ROUTINE_ID);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].title).toBe('Only this one');
    expect(remaining[0].order).toBe(1);
  });
});

describe('deleteRoutine', () => {
  it('throws NotFoundError for a missing id and deletes an existing one', async () => {
    await expect(deleteRoutine(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
    await deleteRoutine(ROUTINE_ID);
    expect(tables.routines.some((row) => row.id === ROUTINE_ID)).toBe(false);
  });
});

describe('addRoutineActivity', () => {
  it('appends the activity after the last order', async () => {
    await addRoutineActivity({ routineId: ROUTINE_ID, title: 'Shower', durationMinutes: 10 });
    const added = tables.routine_activities.find((row) => row.title === 'Shower')!;
    expect(added.order).toBe(3);
    expect(added.user_id).toBe(USER_ID);
  });

  it('rejects activities for a missing routine', async () => {
    await expect(
      addRoutineActivity({ routineId: MISSING_ID, title: 'Nope', durationMinutes: 5 }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('updateRoutineActivity', () => {
  it('updates the activity and throws NotFoundError for a missing one', async () => {
    await updateRoutineActivity(ACTIVITY_A, { title: 'Yoga', durationMinutes: 30 });
    const stored = tables.routine_activities.find((row) => row.id === ACTIVITY_A)!;
    expect(stored.title).toBe('Yoga');
    expect(stored.duration_minutes).toBe(30);
    await expect(
      updateRoutineActivity(MISSING_ID, { title: 'Nope' }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('deleteRoutineActivity', () => {
  it('deletes the activity and throws NotFoundError for a missing one', async () => {
    await deleteRoutineActivity(ACTIVITY_A);
    expect(tables.routine_activities.some((row) => row.id === ACTIVITY_A)).toBe(false);
    await expect(deleteRoutineActivity(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('reorderRoutineActivities', () => {
  it('reorders the activities as given', async () => {
    await reorderRoutineActivities(ROUTINE_ID, [ACTIVITY_A, ACTIVITY_B]);
    const a = tables.routine_activities.find((row) => row.id === ACTIVITY_A)!;
    const b = tables.routine_activities.find((row) => row.id === ACTIVITY_B)!;
    expect(a.order).toBe(1);
    expect(b.order).toBe(2);
  });

  it('rejects a list that misses an activity or repeats one', async () => {
    await expect(reorderRoutineActivities(ROUTINE_ID, [ACTIVITY_A])).rejects.toBeInstanceOf(
      ValidationError,
    );
    await expect(
      reorderRoutineActivities(ROUTINE_ID, [ACTIVITY_A, ACTIVITY_A]),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('logRoutineCompletion', () => {
  it('logs the completion and rejects a missing routine', async () => {
    await logRoutineCompletion(ROUTINE_ID);
    expect(tables.activity_logs).toHaveLength(1);
    expect(tables.activity_logs[0].type).toBe('routine_completed');
    expect(tables.activity_logs[0].entity_id).toBe(ROUTINE_ID);
    await expect(logRoutineCompletion(MISSING_ID)).rejects.toBeInstanceOf(NotFoundError);
  });
});
