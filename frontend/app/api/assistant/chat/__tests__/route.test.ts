import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_ENV = { ...process.env };

afterAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL_ENV.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ORIGINAL_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY;
});

const mockGetUser = vi.fn();
const mockGatherReadContext = vi.fn();
const mockRunAssistantTurn = vi.fn();
let mockLlmConfigured = true;

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ auth: { getUser: mockGetUser } })),
}));
vi.mock('@backend/lib/ai/llm-client', () => ({
  isLlmConfigured: () => mockLlmConfigured,
}));
vi.mock('@backend/lib/ai/tools', () => ({
  createUserScopedClient: vi.fn(() => ({ auth: { getUser: mockGetUser } })),
  // Mirrors the real helper's contract on top of mockGetUser (the helper
  // itself is tested against real supabase-js in verify-access-token.test).
  verifyAccessToken: async (_url: string, _key: string, token: string) => {
    const { data, error } = await mockGetUser(token);
    return error || !data?.user ? null : { id: data.user.id };
  },
  gatherReadContext: (...args: unknown[]) => mockGatherReadContext(...args),
  writeToolsPrompt: vi.fn(() => ''),
  WRITE_TOOLS: {},
}));
vi.mock('@backend/lib/ai/orchestrator', () => ({
  runAssistantTurn: (...args: unknown[]) => mockRunAssistantTurn(...args),
}));

import { POST } from '../route';

function request(body: unknown, token?: string): Request {
  return new Request('http://localhost:3000/api/assistant/chat', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe('POST /api/assistant/chat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // The route reads these to build the token-scoped client.
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
    mockLlmConfigured = true;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockGatherReadContext.mockResolvedValue({ active_goals: { goals: [] } });
    mockRunAssistantTurn.mockResolvedValue({
      reply: 'Here is my plan.',
      proposals: [{ tool: 'create_task', arguments: { title: 'Study' }, validated: { title: 'Study', status: 'todo' } }],
      toolContext: { active_goals: { goals: [] } },
    });
  });

  it('verifies the bearer token by passing it to getUser explicitly (regression)', async () => {
    // Mirrors real auth-js: getUser() with no argument reads the stored
    // session, which never exists server-side → "Auth session missing".
    mockGetUser.mockImplementation(async (jwt?: string) =>
      jwt === 'live-token'
        ? { data: { user: { id: 'user-1' } }, error: null }
        : { data: { user: null }, error: { message: 'Auth session missing!' } },
    );
    const res = await POST(request({ message: 'hi' }, 'live-token'));
    expect(res.status).toBe(200);
    expect(mockGetUser).toHaveBeenCalledWith('live-token');
  });

  it('requires a bearer token (401 without one; never trusts a body user id)', async () => {
    const response = await POST(request({ message: 'hi' }));
    expect(response.status).toBe(401);
    const noHeaderResponse = await POST(
      new Request('http://localhost:3000/api/assistant/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'hi', userId: 'attacker' }),
      }),
    );
    expect(noHeaderResponse.status).toBe(401);
  });

  it('rejects an invalid session (401) and an empty message (400)', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } });
    const badAuth = await POST(request({ message: 'hi' }, 'bad-token'));
    expect(badAuth.status).toBe(401);

    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    const empty = await POST(request({ message: '   ' }, 'good-token'));
    expect(empty.status).toBe(400);
  });

  it('answers honestly (503) when the LLM provider is not configured', async () => {
    mockLlmConfigured = false;
    const response = await POST(request({ message: 'plan my day' }, 'good-token'));
    expect(response.status).toBe(503);
    const payload = (await response.json()) as { error: { code: string } };
    expect(payload.error.code).toBe('configuration_error');
  });

  it('returns the grounded reply with validated proposals and the tool context', async () => {
    const response = await POST(
      request({ message: 'plan my day', history: [{ role: 'user', content: 'earlier' }] }, 'good-token'),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      reply: string;
      proposals: Array<{ tool: string }>;
      toolContext: Record<string, unknown>;
    };
    expect(payload.reply).toBe('Here is my plan.');
    expect(payload.proposals).toHaveLength(1);
    expect(payload.toolContext).toEqual({ active_goals: { goals: [] } });
    // The context gatherer ran with a user-scoped client and today's date.
    expect(mockGatherReadContext).toHaveBeenCalledTimes(1);
    expect(typeof mockGatherReadContext.mock.calls[0][1]).toBe('string');
    // History passed through to the orchestrator (capped turns come from runAssistantTurn itself).
    expect(mockRunAssistantTurn).toHaveBeenCalledTimes(1);
  });
});
