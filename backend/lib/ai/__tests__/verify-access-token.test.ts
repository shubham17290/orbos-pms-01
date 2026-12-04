import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyAccessToken } from '../tools';

/**
 * Regression: the assistant answered "Your session has expired" for every
 * signed-in user. Uses the REAL supabase-js client with only `fetch`
 * stubbed, so the assertion is on the exact headers that go over the wire.
 */

const URL = 'https://example.supabase.co';
const KEY = 'sb_publishable_test_key';

function stubFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; authorization: string | null; apikey: string | null }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      calls.push({ url: String(input), authorization: headers.get('authorization'), apikey: headers.get('apikey') });
      return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    }),
  );
  return calls;
}

describe('verifyAccessToken', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends exactly ONE bearer token (the user JWT) to /auth/v1/user', async () => {
    const calls = stubFetch(200, { id: 'user-1', aud: 'authenticated', role: 'authenticated' });
    const user = await verifyAccessToken(URL, KEY, 'user.jwt.token');
    expect(user).toEqual({ id: 'user-1' });
    const call = calls.find((c) => c.url.includes('/auth/v1/user'));
    expect(call).toBeDefined();
    // The bug produced "Bearer user.jwt.token, Bearer user.jwt.token".
    expect(call?.authorization).toBe('Bearer user.jwt.token');
    expect(call?.apikey).toBe(KEY);
  });

  it('returns null for a token Supabase rejects', async () => {
    stubFetch(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
    expect(await verifyAccessToken(URL, KEY, 'bad.token')).toBeNull();
  });
});
