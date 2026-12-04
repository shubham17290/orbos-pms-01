// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AiAction, AiConversation, AiMessage } from '@backend/types/planner';

const mockNotify = vi.fn();
const mockFetchConversations = vi.fn();
const mockFetchMessages = vi.fn();
const mockFetchActions = vi.fn();
const mockAppendMessage = vi.fn();
const mockCreateConversation = vi.fn();
const mockCreatePendingActions = vi.fn();
const mockExecuteApprovedAction = vi.fn();
const mockRejectAction = vi.fn();
const mockGetSession = vi.fn();
const mockChatFetch = vi.fn();
const mockRenameConversation = vi.fn();

vi.mock('@/hooks/use-data-refresh', () => ({
  useDataRefresh: () => ({ version: 0, notifyDataChanged: mockNotify }),
}));
vi.mock('@backend/services/assistant.service', () => ({
  fetchConversations: () => mockFetchConversations(),
  fetchMessages: (...args: unknown[]) => mockFetchMessages(...args),
  fetchActions: () => mockFetchActions(),
  appendMessage: (...args: unknown[]) => mockAppendMessage(...args),
  createConversation: (...args: unknown[]) => mockCreateConversation(...args),
  createPendingActions: (...args: unknown[]) => mockCreatePendingActions(...args),
  executeApprovedAction: (...args: unknown[]) => mockExecuteApprovedAction(...args),
  rejectAction: (...args: unknown[]) => mockRejectAction(...args),
  renameConversation: (...args: unknown[]) => mockRenameConversation(...args),
  deleteConversation: vi.fn(),
}));
vi.mock('@backend/lib/supabase', () => ({
  getSupabase: () => ({ auth: { getSession: mockGetSession } }),
}));

import AssistantPage from '../page';

// jsdom does not implement scrollIntoView; the chat auto-scroll uses it.
beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const CONVERSATION_ID = 'conv-1';

function conversationFixture(): AiConversation {
  return {
    id: CONVERSATION_ID,
    title: 'Plan my week',
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

function messageFixture(overrides: Partial<AiMessage> = {}): AiMessage {
  return {
    id: `msg-${Math.random().toString(36).slice(2)}`,
    conversationId: CONVERSATION_ID,
    role: 'user',
    content: 'hello',
    toolContext: null,
    actions: null,
    createdAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

function pendingActionFixture(): AiAction {
  return {
    id: 'action-1',
    conversationId: CONVERSATION_ID,
    messageId: 'msg-1',
    toolName: 'create_task',
    arguments: { title: 'Study DBMS chapter 1', priority: 'medium' },
    status: 'pending',
    result: null,
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:00.000Z',
  };
}

describe('AssistantPage', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchConversations.mockResolvedValue([conversationFixture()]);
    mockFetchMessages.mockResolvedValue([]);
    mockFetchActions.mockResolvedValue([]);
    mockAppendMessage.mockImplementation((input: { role: string; content: string }) =>
      Promise.resolve(messageFixture({ role: input.role as 'user' | 'assistant', content: input.content })),
    );
    mockGetSession.mockResolvedValue({ data: { session: { access_token: 'test-token' } } });
    mockCreatePendingActions.mockResolvedValue([pendingActionFixture()]);
  });

  it('shows the honest intro and the conversation list', async () => {
    render(<AssistantPage />);
    await waitFor(() => {
      expect(document.body.innerHTML).toContain('Ask your assistant');
      expect(document.body.innerHTML).toContain('Plan my week');
    }, { timeout: 3000 });
    expect(screen.getByText('Ask your assistant')).toBeInTheDocument();
    expect(screen.getByText('Plan my week')).toBeInTheDocument();
    // The AI-visibility promise is stated on the page itself.
    expect(screen.getByText(/never changes anything without your approval/i)).toBeInTheDocument();
  });

  it('sends a message: persists both turns, calls the chat route, and stores validated proposals as pending actions', async () => {
    const user = userEvent.setup();
    mockChatFetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          reply: 'Here is a suggested first step.',
          proposals: [{ tool: 'create_task', arguments: {}, validated: { title: 'Study DBMS chapter 1' } }],
          toolContext: { active_goals: { goals: [] } },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', mockChatFetch);

    render(<AssistantPage />);
    const composer = await screen.findByRole('textbox', { name: 'Message the assistant' });
    await user.type(composer, 'Plan my week');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(mockAppendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'user', content: 'Plan my week' }),
      );
      expect(mockAppendMessage).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'assistant', content: 'Here is a suggested first step.' }),
      );
    });
    expect(mockChatFetch).toHaveBeenCalledWith(
      '/api/assistant/chat',
      expect.objectContaining({ headers: expect.objectContaining({ authorization: 'Bearer test-token' }) }),
    );
    expect(mockCreatePendingActions).toHaveBeenCalledWith(
      expect.objectContaining({
        messageId: expect.any(String),
        proposals: [{ tool: 'create_task', arguments: { title: 'Study DBMS chapter 1' } }],
      }),
    );
    expect(await screen.findByText('Proposed changes — awaiting your decision')).toBeInTheDocument();
    expect(screen.getByText(/"title": "Study DBMS chapter 1"/)).toBeInTheDocument();
  });

  it('names a "New conversation" after its first message; never renames a titled one', async () => {
    const user = userEvent.setup();
    mockFetchConversations.mockResolvedValue([{ ...conversationFixture(), title: 'New conversation' }]);
    mockRenameConversation.mockResolvedValue(undefined);
    mockChatFetch.mockResolvedValue(
      new Response(JSON.stringify({ reply: 'Hello!', proposals: [], toolContext: {} }), { status: 200 }),
    );
    vi.stubGlobal('fetch', mockChatFetch);

    render(<AssistantPage />);
    const composer = await screen.findByRole('textbox', { name: 'Message the assistant' });
    await waitFor(() => expect(mockFetchMessages).toHaveBeenCalled());
    await user.type(composer, 'Plan my exams');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(mockRenameConversation).toHaveBeenCalledWith(CONVERSATION_ID, 'Plan my exams'));
    expect(await screen.findAllByText('Plan my exams')).not.toHaveLength(0);
  });

  it('renders assistant Markdown (bold, lists) instead of raw asterisks', async () => {
    mockFetchMessages.mockResolvedValue([
      messageFixture({ role: 'assistant', content: 'Your records:\n\n- **Active Goals:** None recorded.' }),
    ]);
    render(<AssistantPage />);
    const bold = await screen.findByText('Active Goals:');
    expect(bold.tagName).toBe('STRONG');
    expect(document.body.textContent).not.toContain('**Active Goals:**');
    expect(mockRenameConversation).not.toHaveBeenCalled();
  });

  it('surfaces an honest configuration banner when the provider is unset (no fake replies)', async () => {
    const user = userEvent.setup();
    mockChatFetch.mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'configuration_error', message: 'not configured' } }), { status: 503 }),
    );
    vi.stubGlobal('fetch', mockChatFetch);

    render(<AssistantPage />);
    await user.type(await screen.findByRole('textbox', { name: 'Message the assistant' }), 'hi');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(mockAppendMessage).toHaveBeenCalledTimes(1); // user message only
      expect(mockAppendMessage).not.toHaveBeenCalledWith(expect.objectContaining({ role: 'assistant' }));
    });
    expect(screen.queryByText('Proposed changes — awaiting your decision')).not.toBeInTheDocument();
  });

  it('approves a pending action through the execution service and refreshes app data', async () => {
    mockFetchActions.mockResolvedValue([pendingActionFixture()]);
    mockExecuteApprovedAction.mockResolvedValue({ ...pendingActionFixture(), status: 'executed', result: { taskId: 't1' } });
    render(<AssistantPage />);
    const approve = await screen.findByRole('button', { name: /Approve/i });
    approve.click();
    await waitFor(() => {
      expect(mockExecuteApprovedAction).toHaveBeenCalledWith('action-1');
      expect(mockNotify).toHaveBeenCalled();
    });
  });

  it('rejects a pending action — nothing executes', async () => {
    mockFetchActions.mockResolvedValue([pendingActionFixture()]);
    mockRejectAction.mockResolvedValue({ ...pendingActionFixture(), status: 'rejected' });
    render(<AssistantPage />);
    const reject = await screen.findByRole('button', { name: /Reject/i });
    reject.click();
    await waitFor(() => {
      expect(mockRejectAction).toHaveBeenCalledWith('action-1');
      expect(mockExecuteApprovedAction).not.toHaveBeenCalled();
    });
  });
});
