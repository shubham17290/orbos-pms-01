import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../errors';

const ORIGINAL_ENV = { ...process.env };

async function loadClient() {
  const module = await import('../llm-client');
  return module;
}

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('llm-client configuration gate', () => {
  it('reports honestly that the assistant is not configured (no fake output)', async () => {
    delete process.env.AI_API_KEY;
    const client = await loadClient();
    expect(client.isLlmConfigured()).toBe(false);
    await expect(client.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toMatchObject({
      code: 'configuration_error',
    });
  });

  it('rejects an unknown provider instead of guessing', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'skynet';
    const client = await loadClient();
    expect(client.isLlmConfigured()).toBe(false);
  });
});

describe('llm-client providers', () => {
  it('calls the OpenAI-compatible API with the bearer token and returns the content', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'openai';
    process.env.AI_MODEL = 'gpt-test';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: 'Hello!' } }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = await loadClient();
    const result = await client.chatComplete([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    expect(result.content).toBe('Hello!');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init.body)) as { model: string; messages: Array<{ role: string }> };
    expect(body.model).toBe('gpt-test');
    expect(body.messages).toHaveLength(2);
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer test-key');
  });

  it('calls Anthropic with the system prompt separate and x-api-key', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'anthropic';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ content: [{ type: 'text', text: 'Bonjour' }] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = await loadClient();
    const result = await client.chatComplete([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    expect(result.content).toBe('Bonjour');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('test-key');
    const body = JSON.parse(String(init.body)) as { system?: string; messages: Array<{ role: string }> };
    expect(body.system).toBe('sys');
    expect(body.messages).toHaveLength(1);
  });

  it('wraps provider errors with the provider message (actionable, not invented)', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'openai';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'quota exceeded' } }), { status: 429 }),
      ),
    );
    const client = await loadClient();
    await expect(client.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow('quota exceeded');
  });
});

describe('llm-client Gemini provider', () => {
  const ORIGINAL_ENV_2 = { ...process.env };
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV_2 };
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('accepts AI_PROVIDER=gemini and defaults to a flash model', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'gemini';
    const client = await loadClient();
    expect(client.isLlmConfigured()).toBe(true);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Hi from Gemini' }] } }] }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = await client.chatComplete([
      { role: 'system', content: 'sys prompt' },
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'earlier answer' },
    ]);
    expect(result.content).toBe('Hi from Gemini');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    const body = JSON.parse(String(init.body)) as {
      systemInstruction: { parts: Array<{ text: string }> };
      contents: Array<{ role: string; parts: Array<{ text: string }> }>;
      generationConfig: { maxOutputTokens: number };
    };
    expect(body.systemInstruction.parts[0].text).toBe('sys prompt');
    expect(body.contents).toEqual([
      { role: 'user', parts: [{ text: 'hello' }] },
      { role: 'model', parts: [{ text: 'earlier answer' }] },
    ]);
    // Padded budget: thinking tokens share it on 2.5-family models.
    expect(body.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(2048);
  });

  it('wraps Gemini quota errors with the provider message', async () => {
    process.env.AI_API_KEY = 'test-key';
    process.env.AI_PROVIDER = 'gemini';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 429, message: 'RESOURCE_EXHAUSTED: free tier limit' } }), { status: 429 }),
      ),
    );
    const client = await loadClient();
    await expect(client.chatComplete([{ role: 'user', content: 'hi' }])).rejects.toThrow('free tier limit');
  });
});
