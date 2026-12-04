import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { requireUserId } from '../../lib/current-user';
import {
  appendMessage,
  createPendingActions,
  createConversation,
  decideAction,
  deleteConversation,
  executeApprovedAction,
  fetchMessages,
  rejectAction,
} from '../assistant.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';
const CONVERSATION_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_CONVERSATION_ID = '44444444-4444-4444-8444-444444444444';
const MESSAGE_ID = '55555555-5555-4555-8555-555555555555';
const ACTION_ID = '66666666-6666-4666-8666-666666666666';
const GOAL_ID = '77777777-7777-4777-8777-777777777777';
const TASK_ID = '88888888-8888-4888-8888-888888888888';

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

class FakeQuery {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private orderings: Array<{ column: string; ascending: boolean }> = [];
  private mode: 'many' | 'single' | 'maybeSingle' = 'many';
  private counter = 0;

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
      const inserted = payloads.map((item) => {
        const row: Row = {
          ...item,
          id: (item.id as string) ?? `fake-${this.table}-${(this.counter += 1)}`,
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
      return this.shape(rows.filter((row) => this.matches(row)));
    }
    if (this.op === 'delete') {
      // Emulate FK cascades for the conversation -> messages case.
      const removed = rows.filter((row) => this.matches(row));
      this.tables[this.table] = rows.filter((row) => !this.matches(row));
      if (this.table === 'ai_conversations') {
        const removedIds = removed.map((row) => row.id);
        this.tables.ai_messages = (this.tables.ai_messages ?? []).filter(
          (row) => !removedIds.includes(row.conversation_id),
        );
      }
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

let tables: Record<string, Row[]>;

beforeEach(() => {
  tables = {
    ai_conversations: [
      { id: CONVERSATION_ID, user_id: USER_ID, title: 'Plan my week', created_at: '2026-12-04T00:00:00.000Z', updated_at: '2026-12-04T00:00:00.000Z' },
      { id: OTHER_CONVERSATION_ID, user_id: OTHER_USER_ID, title: 'Someone else’s chat', created_at: '2026-12-04T00:00:00.000Z', updated_at: '2026-12-04T00:00:00.000Z' },
    ],
    ai_messages: [],
    ai_actions: [
      {
        id: ACTION_ID,
        user_id: USER_ID,
        conversation_id: CONVERSATION_ID,
        message_id: MESSAGE_ID,
        tool_name: 'create_task',
        arguments: { title: 'Study DBMS chapter 1' },
        status: 'pending',
        result: null,
        created_at: '2026-12-04T00:00:00.000Z',
        updated_at: '2026-12-04T00:00:00.000Z',
      },
    ],
    goals: [
      {
        id: GOAL_ID, user_id: USER_ID, title: 'Master DBMS', description: '', category: 'academic',
        priority: 'high', status: 'active', start_date: null, target_date: null, progress: 0,
        manual_progress: 0, created_at: '2026-12-04T00:00:00.000Z', updated_at: '2026-12-04T00:00:00.000Z',
      },
    ],
    goal_milestones: [],
    tasks: [],
    activity_logs: [],
    calendar_events: [],
  };
  vi.mocked(requireUserId).mockResolvedValue(USER_ID);
  vi.mocked(getSupabase).mockReturnValue({
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

describe('conversations & messages', () => {
  it('appends a message and touches the conversation', async () => {
    const message = await appendMessage({
      conversationId: CONVERSATION_ID,
      role: 'assistant',
      content: 'Here is your weekly plan.',
      toolContext: { active_goals: {} },
      actions: null,
    });
    expect(message.role).toBe('assistant');
    expect(message.toolContext).toEqual({ active_goals: {} });
    const conversation = tables.ai_conversations.find((c) => c.id === CONVERSATION_ID)!;
    expect(conversation.updated_at).not.toBe('2026-12-04T00:00:00.000Z');
  });

  it('rejects an empty message and a foreign conversation', async () => {
    await expect(
      appendMessage({ conversationId: CONVERSATION_ID, role: 'user', content: '   ' }),
    ).rejects.toThrow(ValidationError);
    await expect(fetchMessages(OTHER_CONVERSATION_ID)).rejects.toThrow(NotFoundError);
  });

  it('deletes a conversation and cascades its messages, but not another user’s', async () => {
    await appendMessage({ conversationId: CONVERSATION_ID, role: 'user', content: 'hello' });
    await deleteConversation(CONVERSATION_ID);
    expect(tables.ai_conversations.find((c) => c.id === CONVERSATION_ID)).toBeUndefined();
    expect(tables.ai_messages.filter((m) => m.conversation_id === CONVERSATION_ID)).toHaveLength(0);
    expect(tables.ai_conversations.find((c) => c.id === OTHER_CONVERSATION_ID)).toBeDefined();
    await expect(deleteConversation(OTHER_CONVERSATION_ID)).rejects.toThrow(NotFoundError);
  });
});

describe('action lifecycle (spec §13 workflow)', () => {
  it('creates pending actions from validated proposals only', async () => {
    const actions = await createPendingActions({
      conversationId: CONVERSATION_ID,
      messageId: MESSAGE_ID,
      proposals: [{ tool: 'create_goal', arguments: { title: 'Learn GATE syllabus' } }],
    });
    expect(actions).toHaveLength(1);
    expect(actions[0].status).toBe('pending');
    expect(actions[0].arguments).toEqual({ title: 'Learn GATE syllabus' });
  });

  it('rejects a pending action — nothing is executed', async () => {
    const action = await rejectAction(ACTION_ID);
    expect(action.status).toBe('rejected');
    expect(tables.tasks).toHaveLength(0);
  });

  it('executes an approved action through the real task service and records the actual outcome', async () => {
    const action = await executeApprovedAction(ACTION_ID);
    expect(action.status).toBe('executed');
    expect(action.result).toMatchObject({ title: 'Study DBMS chapter 1' });
    expect(tables.tasks.filter((t) => t.user_id === USER_ID)).toHaveLength(1);
    expect((tables.tasks[0] as Row).title).toBe('Study DBMS chapter 1');
    expect((tables.tasks[0] as Row).status).toBe('todo');
  });

  it('records a failed execution honestly when the service rejects the arguments', async () => {
    tables.ai_actions[0].arguments = { title: '' }; // invalid: the task service will reject it
    const action = await executeApprovedAction(ACTION_ID);
    expect(action.status).toBe('failed');
    expect((action.result as { error?: string }).error).toBeTruthy();
    expect(tables.tasks).toHaveLength(0);
  });

  it('refuses to decide an already-decided action', async () => {
    tables.ai_actions[0].status = 'rejected';
    await expect(executeApprovedAction(ACTION_ID)).rejects.toThrow(ValidationError);
    expect(tables.tasks).toHaveLength(0);
  });

  it('never touches another user’s action', async () => {
    tables.ai_actions.push({
      id: '99999999-9999-4999-8999-999999999999',
      user_id: OTHER_USER_ID,
      conversation_id: OTHER_CONVERSATION_ID,
      message_id: null,
      tool_name: 'create_task',
      arguments: { title: 'foreign' },
      status: 'pending',
      result: null,
      created_at: '2026-12-04T00:00:00.000Z',
      updated_at: '2026-12-04T00:00:00.000Z',
    });
    await expect(executeApprovedAction('99999999-9999-4999-8999-999999999999')).rejects.toThrow(NotFoundError);
    expect(tables.tasks.filter((t) => t.user_id === OTHER_USER_ID)).toHaveLength(0);
  });
});
