import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import { createRoutine, reorderRoutineActivities, updateRoutine } from '../routines.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const ROUTINE_ID = '33333333-3333-4333-8333-333333333333';
const ACTIVITY_A = '55555555-5555-4555-8555-555555555555';
const ACTIVITY_B = '66666666-6666-4666-8666-666666666666';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

interface Failures {
  /** Fail the first N inserts into routine_activities (then let later ones through). */
  failActivitiesInsertTimes?: number;
  /** Fail the nth update call on routine_activities (1-based). */
  failActivitiesUpdateAt?: number;
  /** Make deletes from routines fail (orphan cleanup cannot run). */
  failRoutinesDelete?: boolean;
}

let tables: Record<string, Row[]>;
let failures: Failures;
let activityInsertCount = 0;
let activityUpdateCount = 0;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

/**
 * Same in-memory Supabase stand-in as routines.service.test.ts, plus failure
 * injection so the compensating-cleanup paths (M14) can be exercised.
 */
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

  private embed(row: Row): Row {
    if (this.table !== 'routines') return { ...row };
    return {
      ...row,
      routine_activities: (this.tables.routine_activities ?? [])
        .filter((a) => a.routine_id === row.id)
        .map((a) => ({ ...a })),
    };
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'insert') {
      if (this.table === 'routine_activities') {
        activityInsertCount += 1;
        if ((failures.failActivitiesInsertTimes ?? 0) >= activityInsertCount) {
          return { data: null, error: { message: 'activities insert exploded' } };
        }
      }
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
      return this.shape(inserted.map((row) => this.embed(row)));
    }
    if (this.op === 'update') {
      if (this.table === 'routine_activities') {
        activityUpdateCount += 1;
        if (failures.failActivitiesUpdateAt === activityUpdateCount) {
          return { data: null, error: { message: 'activity update exploded' } };
        }
      }
      rows.filter((row) => this.matches(row)).forEach((row) => Object.assign(row, this.payload));
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      if (this.table === 'routines' && failures.failRoutinesDelete) {
        return { data: null, error: { message: 'routine delete exploded' } };
      }
      this.tables[this.table] = rows.filter((row) => !this.matches(row));
      return { data: null, error: null };
    }
    const result = rows.filter((row) => this.matches(row));
    return this.shape(result.map((row) => this.embed(row)));
  }

  private shape(result: Row[]): QueryResult {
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

beforeEach(() => {
  tables = {
    routines: [routineRow()],
    routine_activities: [
      activityRow({ id: ACTIVITY_B, order: 1, title: 'Meditate' }),
      activityRow({ id: ACTIVITY_A, order: 2, title: 'Stretch' }),
    ],
    activity_logs: [],
  };
  failures = {};
  activityInsertCount = 0;
  activityUpdateCount = 0;
  consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe('createRoutine compensating cleanup (M14)', () => {
  it('deletes the created routine when the activities insert fails, and throws', async () => {
    failures.failActivitiesInsertTimes = 1;
    await expect(
      createRoutine({
        name: 'Evening routine',
        description: '',
        active: true,
        activities: [{ title: 'Read', durationMinutes: 20 }],
      }),
    ).rejects.toThrow(/activities insert exploded/);
    // No orphan "0 steps" routine left behind.
    expect(tables.routines).toHaveLength(1);
    expect(tables.routines[0].id).toBe(ROUTINE_ID);
    expect(tables.routine_activities.filter((a) => a.routine_id !== ROUTINE_ID)).toHaveLength(0);
  });

  it('still throws (and logs the partial state) when the orphan cleanup also fails', async () => {
    failures.failActivitiesInsertTimes = 1;
    failures.failRoutinesDelete = true;
    await expect(
      createRoutine({
        name: 'Evening routine',
        description: '',
        active: true,
        activities: [{ title: 'Read', durationMinutes: 20 }],
      }),
    ).rejects.toThrow(/activities insert exploded/);
    // The routine could not be removed: it stays, but success is never
    // returned and the partial state is logged.
    expect(tables.routines).toHaveLength(2);
    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('createRoutine'));
  });
});

describe('updateRoutine replace compensating cleanup (M14)', () => {
  it('restores the old activities when the new insert fails, and throws', async () => {
    // Only the replacement insert fails; the restore insert goes through.
    failures.failActivitiesInsertTimes = 1;
    await expect(
      updateRoutine(ROUTINE_ID, {
        activities: [{ title: 'Only this one', durationMinutes: 15 }],
      }),
    ).rejects.toThrow(/activities insert exploded/);
    const remaining = tables.routine_activities.filter((row) => row.routine_id === ROUTINE_ID);
    expect(remaining.map((row) => row.title).sort()).toEqual(['Meditate', 'Stretch']);
    expect(remaining.map((row) => row.order).sort()).toEqual([1, 2]);
  });

  it('logs the partial state when restoring the old activities also fails', async () => {
    // The delete succeeds, the replacement insert fails, and the restore
    // insert fails too (fail the first two inserts) — the routine is left
    // with no activities.
    failures.failActivitiesInsertTimes = 2;
    await expect(
      updateRoutine(ROUTINE_ID, {
        activities: [{ title: 'Only this one', durationMinutes: 15 }],
      }),
    ).rejects.toThrow(/activities insert exploded/);
    expect(
      tables.routine_activities.filter((row) => row.routine_id === ROUTINE_ID),
    ).toHaveLength(0);
    expect(consoleErrorSpy).toHaveBeenCalledWith(expect.stringContaining('updateRoutine'));
  });
});

describe('reorderRoutineActivities compensating cleanup (M14)', () => {
  it('restores the original order when a later row update fails, and throws a clear error', async () => {
    failures.failActivitiesUpdateAt = 2;
    await expect(reorderRoutineActivities(ROUTINE_ID, [ACTIVITY_A, ACTIVITY_B])).rejects.toThrow(
      /Could not reorder the routine's activities/,
    );
    const a = tables.routine_activities.find((row) => row.id === ACTIVITY_A)!;
    const b = tables.routine_activities.find((row) => row.id === ACTIVITY_B)!;
    expect(a.order).toBe(2);
    expect(b.order).toBe(1);
  });
});

describe('routine activity validation (M5)', () => {
  it('rejects creating a routine without activities or with an empty list', async () => {
    await expect(
      createRoutine({ name: 'Empty', description: '', active: true, activities: [] }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      // @ts-expect-error missing activities entirely
      createRoutine({ name: 'Empty', description: '', active: true }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(tables.routines).toHaveLength(1);
  });

  it('rejects replacing the activity list with an empty one', async () => {
    await expect(updateRoutine(ROUTINE_ID, { activities: [] })).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(tables.routine_activities.filter((row) => row.routine_id === ROUTINE_ID)).toHaveLength(2);
  });
});
