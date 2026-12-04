import { ApiError } from '../errors';

/**
 * LLM provider abstraction (spec §7: "LLM API integration; AI orchestration
 * layer"). The provider is an environment choice — never hard-coded:
 *
 *   AI_PROVIDER = 'gemini' | 'openai' | 'anthropic'  (default 'openai')
 *   AI_API_KEY  = the provider secret      (server-side ONLY — the key
 *                must never reach the client bundle; only this module,
 *                imported exclusively by the /api/assistant route, reads it)
 *   AI_MODEL    = model id for the provider (sane default per provider;
 *                e.g. 'gemini-3.5-flash-lite' for the Gemini free tier)
 *   AI_BASE_URL = optional override (self-hosted / proxy gateways)
 *
 * The key is read lazily per call: builds in environments without the
 * secret succeed, and the assistant surfaces an honest configuration_error
 * instead of pretending to work (spec rule 17: no fake AI).
 */

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmCompletion {
  content: string;
}

interface ProviderConfig {
  provider: 'gemini' | 'openai' | 'anthropic';
  apiKey: string;
  model: string;
  baseUrl: string;
}

function readConfig(): ProviderConfig | null {
  const apiKey = process.env.AI_API_KEY ?? '';
  if (!apiKey) return null;
  const provider = (process.env.AI_PROVIDER ?? 'openai').toLowerCase();
  if (provider !== 'gemini' && provider !== 'openai' && provider !== 'anthropic') return null;
  return {
    provider,
    apiKey,
    model:
      // `||` (not `??`): an empty AI_MODEL= line falls back to the default.
      process.env.AI_MODEL ||
      (provider === 'anthropic'
        ? 'claude-3-5-sonnet-latest'
        : provider === 'gemini'
          ? 'gemini-3.5-flash-lite'
          : 'gpt-4o-mini'),
    baseUrl: process.env.AI_BASE_URL ?? '',
  };
}

/** True when the assistant can actually call a model. The UI shows an
 * honest setup banner when this is false — nothing is faked. */
export function isLlmConfigured(): boolean {
  return readConfig() !== null;
}

interface RawProviderResponse {
  content?: unknown;
  choices?: Array<{ message?: { content?: unknown } }>;
  candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>;
  error?: { message?: unknown };
}

/** Single chat completion. Non-configured → honest configuration_error.
 * Provider/HTTP errors are wrapped in ApiError('database_error') with the
 * provider's own message — actionable, never invented. */
export async function chatComplete(messages: LlmMessage[], options?: { maxTokens?: number }): Promise<LlmCompletion> {
  const config = readConfig();
  if (!config) {
    throw new ApiError(
      'configuration_error',
      'The AI assistant is not configured yet. Set AI_PROVIDER (gemini, openai or anthropic), AI_API_KEY and AI_MODEL as server-side environment variables to enable it.',
    );
  }
  const maxTokens = options?.maxTokens ?? 1024;

  let url: string;
  let headers: Record<string, string>;
  let body: unknown;

  if (config.provider === 'gemini') {
    // Gemini generateContent API. The system prompt travels separately in
    // systemInstruction; 'assistant' history maps to the 'model' role.
    // The token budget is padded: 2.5-family models spend thinking tokens
    // from the same budget, and a tight budget yields empty text.
    url = `${config.baseUrl || 'https://generativelanguage.googleapis.com'}/v1beta/models/${config.model}:generateContent`;
    headers = { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey };
    body = {
      systemInstruction: {
        parts: [{ text: messages.find((m) => m.role === 'system')?.content ?? '' }],
      },
      contents: messages
        .filter((m) => m.role !== 'system')
        .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: Math.max(maxTokens, 2048) },
    };
  } else if (config.provider === 'anthropic') {
    url = `${config.baseUrl || 'https://api.anthropic.com'}/v1/messages`;
    headers = {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
    };
    body = {
      model: config.model,
      max_tokens: maxTokens,
      messages: messages.filter((m) => m.role !== 'system'),
      system: messages.find((m) => m.role === 'system')?.content,
    };
  } else {
    url = `${config.baseUrl || 'https://api.openai.com'}/v1/chat/completions`;
    headers = {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
    };
    body = { model: config.model, max_tokens: maxTokens, messages };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new ApiError('database_error', `Could not reach the AI provider: ${error instanceof Error ? error.message : 'network error'}`);
  }

  let payload: RawProviderResponse;
  try {
    payload = (await response.json()) as RawProviderResponse;
  } catch {
    throw new ApiError('database_error', `The AI provider returned an unreadable response (status ${response.status}).`);
  }

  if (!response.ok) {
    const providerMessage =
      typeof payload.error?.message === 'string' ? payload.error.message : `status ${response.status}`;
    throw new ApiError('database_error', `The AI provider rejected the request: ${providerMessage}`);
  }

  const content =
    config.provider === 'gemini'
      ? (Array.isArray(payload.candidates?.[0]?.content?.parts)
          ? (payload.candidates as Array<{ content?: { parts?: Array<{ text?: unknown }> } }>)[0].content!.parts!
              .map((part) => (part && typeof part === 'object' && 'text' in part ? String(part.text) : ''))
              .join('')
          : '')
      : config.provider === 'anthropic'
        ? (Array.isArray(payload.content)
            ? payload.content.map((block) => (block && typeof block === 'object' && 'text' in block ? String((block as { text: unknown }).text) : '')).join('')
            : '')
        : (typeof payload.choices?.[0]?.message?.content === 'string' ? payload.choices[0].message.content : '');

  if (!content) {
    throw new ApiError('database_error', 'The AI provider returned an empty response.');
  }
  return { content };
}
