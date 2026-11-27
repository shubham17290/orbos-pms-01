import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import { exchangeAuthCode, signUp } from '../auth.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));
vi.mock('../../lib/current-user', () => ({ requireUserId: vi.fn(), getCurrentUserId: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const SESSION = { access_token: 'fake-token', user: { id: USER_ID } };
// Deliberately no `identities` field: some Supabase responses omit it.
const AUTH_USER = { id: USER_ID, email: 'ada@example.com', user_metadata: { name: 'Ada' } };

const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  exchangeCodeForSession: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.signUp.mockResolvedValue({ data: { user: AUTH_USER, session: SESSION }, error: null });
  auth.getSession.mockResolvedValue({ data: { session: SESSION }, error: null });
  auth.exchangeCodeForSession.mockResolvedValue({
    data: { session: SESSION, user: AUTH_USER },
    error: null,
  });
  vi.mocked(getSupabase).mockReturnValue({
    auth,
    from: () => {
      throw new Error('profiles table should not be touched on these paths');
    },
  } as unknown as SupabaseClient);
});

describe('signUp duplicate-account check (L14)', () => {
  it('treats a missing identities list as an existing account, not a confirmation wait', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { ...AUTH_USER, identities: undefined }, session: null },
      error: null,
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'account_exists' });
  });

  it('still detects the duplicate behind an empty identities list', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { ...AUTH_USER, identities: [] }, session: null },
      error: null,
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'account_exists' });
  });

  it('still asks a genuinely new account to confirm its email', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { ...AUTH_USER, identities: [{ id: 'identity-1' }] }, session: null },
      error: null,
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'email_confirmation_required' });
  });
});

describe('exchangeAuthCode session polling (L13)', () => {
  it('succeeds when the session appears after the exchange failed (slow auto-detection)', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'code already used' },
    });
    auth.getSession
      .mockResolvedValueOnce({ data: { session: null }, error: null })
      .mockResolvedValueOnce({ data: { session: null }, error: null })
      .mockResolvedValue({ data: { session: SESSION }, error: null });
    await expect(exchangeAuthCode('some-code', 1000)).resolves.toBeUndefined();
    expect(auth.getSession).toHaveBeenCalled();
  });

  it('throws a readable error when no session appears before the timeout', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'invalid code' },
    });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(exchangeAuthCode('stale-code', 250)).rejects.toBeInstanceOf(ApiError);
    await expect(exchangeAuthCode('stale-code', 250)).rejects.toThrow(/invalid or has expired/);
  });
});
