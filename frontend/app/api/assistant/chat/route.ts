import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ApiError } from '@backend/lib/errors';
import { isLlmConfigured } from '@backend/lib/ai/llm-client';
import { createUserScopedClient, gatherReadContext } from '@backend/lib/ai/tools';
import { runAssistantTurn } from '@backend/lib/ai/orchestrator';

export const dynamic = 'force-dynamic';

/**
 * Server-side AI chat endpoint (spec §12: the LLM key must NEVER reach the
 * client; spec §13: context retrieval + tool permissions live here).
 *
 * Auth: the browser sends its Supabase access token; the route verifies it
 * with Supabase Auth and only then builds a token-scoped client so every
 * read-tool query is RLS-scoped to that user. No user id is ever trusted
 * from the request body.
 *
 * Flow: verify user → gather read-tool context → orchestrator (system
 * prompt grounded ONLY in that context, proposal extraction + validation)
 * → return { reply, proposals, toolContext }. The client persists the
 * messages and pending ai_actions; nothing is written here.
 */

interface ChatRequestBody {
  message?: unknown;
  history?: unknown;
}

export async function POST(request: Request) {
  let accessToken = '';
  const authHeader = request.headers.get('authorization') ?? '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    accessToken = authHeader.slice(7).trim();
  }
  if (!accessToken) {
    return NextResponse.json({ error: { code: 'unauthenticated', message: 'Sign in to use the assistant.' } }, { status: 401 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: { code: 'configuration_error', message: 'Supabase is not configured.' } }, { status: 500 });
  }

  // Verify the token and get the authenticated identity server-side.
  // The token MUST be passed explicitly: getUser() without an argument reads
  // the client's stored session, which never exists server-side
  // (persistSession: false) — it would reject every valid token.
  const authClient = createUserScopedClient(supabaseUrl, anonKey, accessToken);
  const { data: userData, error: userError } = await authClient.auth.getUser(accessToken);
  if (userError || !userData?.user) {
    return NextResponse.json({ error: { code: 'unauthenticated', message: 'Your session has expired. Sign in again.' } }, { status: 401 });
  }

  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: { code: 'validation_error', message: 'Invalid request body.' } }, { status: 400 });
  }
  const message = typeof body.message === 'string' ? body.message : '';
  const history = Array.isArray(body.history)
    ? (body.history as Array<{ role?: unknown; content?: unknown }>)
        .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
        .slice(-10)
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))
    : [];
  if (!message.trim()) {
    return NextResponse.json({ error: { code: 'validation_error', message: 'Message cannot be empty.' } }, { status: 400 });
  }

  if (!isLlmConfigured()) {
    return NextResponse.json(
      {
        error: {
          code: 'configuration_error',
          message:
            'The AI assistant is not configured yet. Set AI_PROVIDER (gemini, openai or anthropic), AI_API_KEY and AI_MODEL as server-side environment variables to enable it.',
        },
      },
      { status: 503 },
    );
  }

  try {
    const dataClient = createUserScopedClient(supabaseUrl, anonKey, accessToken);
    const today = new Date().toISOString().slice(0, 10);
    const readContext = await gatherReadContext(dataClient, today);
    const result = await runAssistantTurn(message, history, {
      today,
      readContext,
      llmChat: async (llmMessages) => {
        const { chatComplete } = await import('@backend/lib/ai/llm-client');
        return chatComplete(llmMessages);
      },
    });
    return NextResponse.json({
      reply: result.reply,
      proposals: result.proposals,
      toolContext: result.toolContext,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.code === 'configuration_error' ? 503 : 502 });
    }
    return NextResponse.json({ error: { code: 'unknown_error', message: 'The assistant could not complete this turn.' } }, { status: 500 });
  }
}
