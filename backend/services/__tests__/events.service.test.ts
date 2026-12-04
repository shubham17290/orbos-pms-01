import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  createEvent,
  deleteEvent,
  eventsOverlap,
  fetchEvent,
  fetchEvents,
  findEventConflicts,
  updateEvent,
} from '../events.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const EVENT_ID = '55555555-5555-4555-8555-555555555555';
const MISSING_ID = '66666666-6666-4666-8666-666666666666';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private rangeFilters: Array<{ column: string; op: 'gte' | 'lte'; value: unknown }> = [];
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

  gte(column: string, value: unknown): this {
    this.rangeFilters.push({ column, op: 'gte', value });
    return this;
  }

  lte(column: string, value: unknown): this {
    this.rangeFilters.push({ column, op: 'lte', value });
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
    return (
      this.filters.every((filter) => row[filter.column] === filter.value) &&
      this.rangeFilters.every(({ column, op, value }) =>
        op === 'gte' ? String(row[column]) >= String(value) : String(row[column]) <= String(value),
      )
    );
  }

  private execute(): QueryResult {
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'insert') {
      const payloads = Array.isArray(this.payload) ? this.payload : [this.payload as Row];
      const inserted = payloads.map((item, index) => {
        const row: Row = {
          ...item,
          id: (item.id as string) ?? `fake-id-${index}`,
          created_at: '2026-12-04T00:00:00.000Z',
          updated_at: '2026-12-04T00:00:00.000Z',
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

function eventRow(overrides: Partial<Row> = {}): Row {
  return {
    id: EVENT_ID,
    user_id: USER_ID,
    title: 'GATE mock test',
    description: 'Full syllabus mock',
    category: 'Study',
    start_time: '2026-12-10T04:30:00.000Z',
    end_time: '2026-12-10T07:30:00.000Z',
    all_day: false,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    calendar_events: [
      eventRow(),
      eventRow({
        id: '77777777-7777-4777-8777-777777777777',
        title: 'Someone else’s event',
        user_id: OTHER_USER_ID,
        start_time: '2026-12-09T10:00:00.000Z',
        end_time: '2026-12-09T11:00:00.000Z',
      }),
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchEvents', () => {
  it('returns only the current user’s events, soonest first', async () => {
    tables.calendar_events.push(
      eventRow({ id: '88888888-8888-4888-8888-888888888888', title: 'Earlier', start_time: '2026-12-09T00:00:00.000Z', end_time: '2026-12-09T01:00:00.000Z' }),
    );
    const events = await fetchEvents();
    expect(events.map((e) => e.title)).toEqual(['Earlier', 'GATE mock test']);
  });

  it('filters by an inclusive start_time range', async () => {
    const events = await fetchEvents({ from: '2026-12-10T00:00:00.000Z', to: '2026-12-10T23:59:59.000Z' });
    expect(events.map((e) => e.title)).toEqual(['GATE mock test']);
    const empty = await fetchEvents({ from: '2026-11-01T00:00:00.000Z', to: '2026-11-30T23:59:59.000Z' });
    expect(empty).toEqual([]);
  });
});

describe('fetchEvent', () => {
  it('returns the event for its owner', async () => {
    const event = await fetchEvent(EVENT_ID);
    expect(event?.title).toBe('GATE mock test');
    expect(event?.startTime).toBe('2026-12-10T04:30:00.000Z');
    expect(event?.allDay).toBe(false);
  });

  it('returns null (never leaks) for another user’s event', async () => {
    expect(await fetchEvent('77777777-7777-4777-8777-777777777777')).toBeNull();
  });

  it('rejects a malformed id', async () => {
    await expect(fetchEvent('nope')).rejects.toThrow(ValidationError);
  });
});

describe('createEvent', () => {
  it('creates with UTC ISO times', async () => {
    const event = await createEvent({
      title: 'Library session',
      description: '',
      category: 'Study',
      startTime: '2026-12-11T05:00:00.000Z',
      endTime: '2026-12-11T07:00:00.000Z',
      allDay: false,
    });
    expect(event.startTime).toBe('2026-12-11T05:00:00.000Z');
    const row = tables.calendar_events.find((r) => r.title === 'Library session');
    expect(row?.user_id).toBe(USER_ID);
  });

  it('rejects an inverted range with a readable error', async () => {
    await expect(
      createEvent({
        title: 'Backwards',
        description: '',
        category: 'General',
        startTime: '2026-12-11T07:00:00.000Z',
        endTime: '2026-12-11T05:00:00.000Z',
        allDay: false,
      }),
    ).rejects.toThrow(ValidationError);
    expect(tables.calendar_events.find((r) => r.title === 'Backwards')).toBeUndefined();
  });

  it('rejects an empty title', async () => {
    await expect(
      createEvent({ title: '  ', description: '', category: 'General', startTime: '2026-12-11T05:00:00.000Z', endTime: '2026-12-11T06:00:00.000Z', allDay: false }),
    ).rejects.toThrow(ValidationError);
  });
});

describe('updateEvent', () => {
  it('patches fields and bumps updated_at', async () => {
    await updateEvent(EVENT_ID, { title: 'GATE mock test #2', allDay: true });
    const row = tables.calendar_events.find((r) => r.id === EVENT_ID)!;
    expect(row.title).toBe('GATE mock test #2');
    expect(row.all_day).toBe(true);
    expect(row.updated_at).not.toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects a patch that inverts the effective range', async () => {
    await expect(updateEvent(EVENT_ID, { endTime: '2026-12-10T00:00:00.000Z' })).rejects.toThrow(
      ValidationError,
    );
  });

  it('throws NotFoundError for another user’s event', async () => {
    await expect(updateEvent('77777777-7777-4777-8777-777777777777', { title: 'X' })).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe('deleteEvent', () => {
  it('deletes the current user’s event', async () => {
    await deleteEvent(EVENT_ID);
    expect(tables.calendar_events.find((r) => r.id === EVENT_ID)).toBeUndefined();
  });

  it('throws NotFoundError for another user’s event and leaves it intact', async () => {
    await expect(deleteEvent('77777777-7777-4777-8777-777777777777')).rejects.toThrow(NotFoundError);
    expect(tables.calendar_events.find((r) => r.user_id === OTHER_USER_ID)).toBeDefined();
  });
});

describe('conflict detection (spec Module 05)', () => {
  const a = { id: 'a', title: 'A', startTime: '2026-12-10T04:30:00.000Z', endTime: '2026-12-10T07:30:00.000Z', allDay: false };

  it('flags overlapping timed events (any overlap counts)', () => {
    const during = { id: 'b', title: 'B', startTime: '2026-12-10T05:00:00.000Z', endTime: '2026-12-10T06:00:00.000Z', allDay: false };
    const touchesStart = { id: 'c', title: 'C', startTime: '2026-12-10T00:00:00.000Z', endTime: '2026-12-10T04:30:00.000Z', allDay: false };
    const touchesEnd = { id: 'd', title: 'D', startTime: '2026-12-10T07:30:00.000Z', endTime: '2026-12-10T08:00:00.000Z', allDay: false };
    expect(eventsOverlap(a, during)).toBe(true);
    expect(eventsOverlap(a, touchesStart)).toBe(false);
    expect(eventsOverlap(a, touchesEnd)).toBe(false);
    expect(findEventConflicts(during, [a])).toHaveLength(1);
    expect(findEventConflicts(touchesEnd, [a])).toHaveLength(0);
  });

  it('excludes all-day events and the event itself (for edits)', () => {
    const allDay = { id: 'b', title: 'Holiday', startTime: '2026-12-10T00:00:00.000Z', endTime: '2026-12-10T23:59:59.000Z', allDay: true };
    expect(eventsOverlap(a, allDay)).toBe(false);
    expect(findEventConflicts({ startTime: a.startTime, endTime: a.endTime, allDay: false, id: 'a' }, [a])).toHaveLength(0);
  });
});
