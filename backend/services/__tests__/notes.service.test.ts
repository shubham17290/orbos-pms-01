import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  createNote,
  deleteNote,
  fetchNote,
  fetchNotes,
  updateNote,
} from '../notes.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const GOAL_ID = '33333333-3333-4333-8333-333333333333';
const TASK_ID = '44444444-4444-4444-8444-444444444444';
const NOTE_ID = '55555555-5555-4555-8555-555555555555';
const MISSING_ID = '66666666-6666-4666-8666-666666666666';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

/** Minimal in-memory stand-in for the Supabase query builder (same harness
 * as tasks.service.test.ts, plus `contains` for tags and `or` for the
 * title/body search filter). */
class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private containsFilters: Array<{ column: string; value: unknown[] }> = [];
  private orExpressions: string[] = [];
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

  contains(column: string, value: unknown[]): this {
    this.containsFilters.push({ column, value });
    return this;
  }

  /** PostgREST `or=` expression, e.g. `title.ilike.%foo%,body.ilike.%foo%`. */
  or(expression: string): this {
    this.orExpressions.push(expression);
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
      this.containsFilters.every(
        (filter) =>
          Array.isArray(row[filter.column]) &&
          (filter.value as unknown[]).every((v) => (row[filter.column] as unknown[]).includes(v)),
      ) &&
      this.orExpressions.every((expression) =>
        // PostgREST `or=` means ANY clause matches. Clauses themselves
        // cannot contain raw commas from the term (sanitized upstream),
        // so a flat split is faithful here.
        expression.split(',').some((clause) => {
          const [column, op, ...rest] = clause.split('.');
          const pattern = rest.join('.');
          if (op !== 'ilike') return false;
          const needle = pattern.replace(/^%/, '').replace(/%$/, '').toLowerCase();
          return String(row[column] ?? '')
            .toLowerCase()
            .includes(needle);
        }),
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
    // Multi-key ordering: apply the orderings last-to-first so the FIRST
    // listed key (e.g. pinned desc) dominates, matching PostgREST's
    // multi-column ORDER BY.
    for (const { column, ascending } of [...this.orderings].reverse()) {
      result = [...result].sort((a, b) => {
        const left = a[column] as string | number | boolean;
        const right = b[column] as string | number | boolean;
        if (left === right) return 0;
        const less = left < right;
        return ascending ? less ? -1 : 1 : less ? 1 : -1;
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

function noteRow(overrides: Partial<Row> = {}): Row {
  return {
    id: NOTE_ID,
    user_id: USER_ID,
    title: 'DBMS notes',
    body: 'Chapter 1: relational algebra',
    category: 'General',
    pinned: false,
    archived: false,
    tags: [],
    goal_id: null,
    task_id: null,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-02T00:00:00.000Z',
    ...overrides,
  };
}

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    notes: [
      noteRow({ updated_at: '2026-12-02T00:00:00.000Z' }),
      noteRow({
        id: '77777777-7777-4777-8777-777777777777',
        title: 'Pinned study plan',
        body: 'Week 1: fundamentals',
        pinned: true,
        updated_at: '2026-12-01T00:00:00.000Z',
      }),
      noteRow({
        id: '88888888-8888-4888-8888-888888888888',
        user_id: OTHER_USER_ID,
        title: 'Someone else’s private note',
      }),
    ],
    goals: [
      {
        id: GOAL_ID,
        user_id: USER_ID,
        title: 'Graduate',
        description: '',
        category: 'academic',
        priority: 'high',
        status: 'active',
        start_date: null,
        target_date: null,
        progress: 0,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
    tasks: [
      {
        id: TASK_ID,
        user_id: USER_ID,
        title: 'Read chapter 1',
        description: '',
        status: 'todo',
        priority: 'medium',
        category: 'General',
        due_date: null,
        due_time: null,
        goal_id: GOAL_ID,
        parent_task_id: null,
        completed_at: null,
        created_at: '2026-12-01T00:00:00.000Z',
        updated_at: '2026-12-01T00:00:00.000Z',
      },
    ],
    activity_logs: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('fetchNotes', () => {
  it('returns only the current user’s notes, pinned first then newest edited', async () => {
    const notes = await fetchNotes();
    expect(notes.map((n) => n.title)).toEqual(['Pinned study plan', 'DBMS notes']);
  });

  it('hides archived notes when asked, includes them otherwise', async () => {
    tables.notes.push(
      noteRow({
        id: '99999999-9999-4999-8999-999999999999',
        title: 'Old archived note',
        archived: true,
      }),
    );
    expect(await fetchNotes({ archived: false })).toHaveLength(2);
    const archivedOnly = await fetchNotes({ archived: true });
    expect(archivedOnly.map((n) => n.title)).toEqual(['Old archived note']);
    expect(await fetchNotes()).toHaveLength(3);
  });

  it('searches title and body case-insensitively', async () => {
    const byTitle = await fetchNotes({ search: 'dbms' });
    expect(byTitle.map((n) => n.title)).toEqual(['DBMS notes']);
    const byBody = await fetchNotes({ search: 'RELATIONAL' });
    expect(byBody).toHaveLength(1);
  });

  it('strips PostgREST filter syntax characters from the search term', async () => {
    // A raw term like `),title.ilike.%DBMS` would otherwise append an extra
    // clause to the or= filter and match "DBMS notes" via injection; the
    // sanitized term searches for the literal string instead.
    const injected = await fetchNotes({ search: '),title.ilike.%DBMS' });
    expect(injected.map((n) => n.title)).toEqual([]);
    // A clean term still matches after sanitization.
    const clean = await fetchNotes({ search: 'dbms' });
    expect(clean.map((n) => n.title)).toEqual(['DBMS notes']);
  });

  it('filters by tag (contains)', async () => {
    tables.notes[0].tags = ['dbms', 'exam'];
    const notes = await fetchNotes({ tag: 'dbms' });
    expect(notes).toHaveLength(1);
    expect(notes[0].tags).toEqual(['dbms', 'exam']);
    expect(await fetchNotes({ tag: 'nope' })).toHaveLength(0);
  });

  it('filters by category, goal and task', async () => {
    tables.notes[0].category = 'Study';
    tables.notes[0].goal_id = GOAL_ID;
    expect((await fetchNotes({ category: 'Study' })).length).toBe(1);
    expect((await fetchNotes({ goalId: GOAL_ID })).length).toBe(1);
    expect((await fetchNotes({ taskId: TASK_ID })).length).toBe(0);
  });
});

describe('fetchNote', () => {
  it('returns the note for its owner', async () => {
    const note = await fetchNote(NOTE_ID);
    expect(note?.title).toBe('DBMS notes');
    expect(note?.tags).toEqual([]);
    expect(note?.goalId).toBeNull();
  });

  it('returns null (never leaks) for another user’s note', async () => {
    expect(await fetchNote('88888888-8888-4888-8888-888888888888')).toBeNull();
  });

  it('rejects a malformed id', async () => {
    await expect(fetchNote('not-a-uuid')).rejects.toThrow(ValidationError);
  });
});

describe('createNote', () => {
  it('creates with mapped fields and de-duplicates tags case-insensitively', async () => {
    const note = await createNote({
      title: 'GATE formulas',
      body: 'Normal forms: 1NF, 2NF, 3NF, BCNF',
      category: 'Study',
      pinned: true,
      archived: false,
      tags: ['GATE', 'gate', '  DBMS  '],
      goalId: GOAL_ID,
      taskId: TASK_ID,
    });
    expect(note.title).toBe('GATE formulas');
    expect(note.goalId).toBe(GOAL_ID);
    expect(note.taskId).toBe(TASK_ID);
    expect(note.tags).toEqual(['GATE', 'DBMS']);
    const row = tables.notes.find((n) => n.title === 'GATE formulas');
    expect(row?.user_id).toBe(USER_ID);
    expect(row?.pinned).toBe(true);
  });

  it('rejects an empty title and oversized bodies', async () => {
    await expect(
      createNote({
        title: '   ',
        body: '',
        category: 'General',
        pinned: false,
        archived: false,
        tags: [],
        goalId: null,
        taskId: null,
      }),
    ).rejects.toThrow(ValidationError);
    await expect(
      createNote({
        title: 'ok',
        body: 'x'.repeat(50001),
        category: 'General',
        pinned: false,
        archived: false,
        tags: [],
        goalId: null,
        taskId: null,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('rejects more than 20 tags', async () => {
    const tags = Array.from({ length: 21 }, (_, i) => `tag-${i}`);
    await expect(
      createNote({
        title: 'ok',
        body: '',
        category: 'General',
        pinned: false,
        archived: false,
        tags,
        goalId: null,
        taskId: null,
      }),
    ).rejects.toThrow(ValidationError);
  });
});

describe('updateNote', () => {
  it('patches supplied fields and bumps updated_at', async () => {
    await updateNote(NOTE_ID, { pinned: true, tags: ['focus'] });
    const row = tables.notes.find((n) => n.id === NOTE_ID);
    expect(row?.pinned).toBe(true);
    expect(row?.tags).toEqual(['focus']);
    expect(row?.title).toBe('DBMS notes');
    expect(row?.updated_at).not.toBe('2026-12-02T00:00:00.000Z');
  });

  it('leaves the row untouched for an empty patch', async () => {
    await updateNote(NOTE_ID, {});
    const row = tables.notes.find((n) => n.id === NOTE_ID);
    expect(row?.updated_at).toBe('2026-12-02T00:00:00.000Z');
  });

  it('throws NotFoundError for another user’s note', async () => {
    await expect(updateNote('88888888-8888-4888-8888-888888888888', { pinned: true })).rejects.toThrow(
      NotFoundError,
    );
  });

  it('throws NotFoundError for a missing id', async () => {
    await expect(updateNote(MISSING_ID, { pinned: true })).rejects.toThrow(NotFoundError);
  });
});

describe('deleteNote', () => {
  it('deletes the current user’s note', async () => {
    await deleteNote(NOTE_ID);
    expect(tables.notes.find((n) => n.id === NOTE_ID)).toBeUndefined();
  });

  it('throws NotFoundError for another user’s note and leaves it intact', async () => {
    await expect(deleteNote('88888888-8888-4888-8888-888888888888')).rejects.toThrow(NotFoundError);
    expect(tables.notes.find((n) => n.user_id === OTHER_USER_ID)).toBeDefined();
  });
});
