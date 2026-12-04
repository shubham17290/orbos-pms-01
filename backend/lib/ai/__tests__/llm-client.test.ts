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
