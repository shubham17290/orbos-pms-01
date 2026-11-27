import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, UnauthenticatedError, ValidationError } from '../../lib/errors';
import { getSupabase } from '../../lib/supabase';
import {
  changePassword,
  clearAuthVerification,
  exchangeAuthCode,
  getAuthUser,
  getCurrentUser,
  getProfileForAuthUser,
  requestEmailChange,
  requestPasswordReset,
  resendConfirmationEmail,
  signIn,
  signOut,
  signUp,
  updateCurrentUser,
  updatePassword,
  verifyEmailLink,
  wasAuthVerifiedRecently,
} from '../auth.service';

vi.mock('../../lib/supabase', () => ({ getSupabase: vi.fn() }));

const USER_ID = '11111111-1111-4111-8111-111111111111';
const AUTH_USER = { id: USER_ID, email: 'ada@example.com', user_metadata: { name: 'Ada' }, identities: [{ id: 'identity-1' }] };
const SESSION = { access_token: 'fake-token', user: AUTH_USER };

type Row = Record<string, unknown>;

/** Minimal in-memory stand-in for the Supabase query builder (profiles only). */
class FakeQuery {
  private op: 'select' | 'upsert' | 'update' = 'select';
  private payload: Row | null = null;
  private filters: Array<{ column: string; value: unknown }> = [];
  private mode: 'many' | 'single' | 'maybeSingle' = 'many';

  constructor(
    private table: string,
    private tables: Record<string, Row[]>,
  ) {}

  select(): this {
    return this;
  }

  upsert(payload: Row, _options?: unknown): this {
    this.op = 'upsert';
    this.payload = payload;
    return this;
  }

  update(payload: Row): this {
    this.op = 'update';
    this.payload = payload;
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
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

  then(onFulfilled: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown): unknown {
    return Promise.resolve(this.execute()).then(onFulfilled, onRejected);
  }

  private matches(row: Row): boolean {
    return this.filters.every((filter) => row[filter.column] === filter.value);
  }

  private execute(): { data: unknown; error: { message: string; code?: string } | null } {
    if (failDb) return { data: null, error: { message: 'database down' } };
    const rows = this.tables[this.table] ?? [];
    if (this.op === 'upsert') {
      const row: Row = {
        ...this.payload,
        created_at: '2026-11-22T00:00:00.000Z',
        updated_at: '2026-11-22T00:00:00.000Z',
      };
      const index = rows.findIndex((item) => item.id === row.id);
      if (index >= 0) rows[index] = { ...rows[index], ...row };
      else rows.push(row);
      return this.shape([rows.find((item) => item.id === row.id)!]);
    }
    if (this.op === 'update') {
      const matched = rows.filter((row) => this.matches(row));
      matched.forEach((row) => Object.assign(row, this.payload));
      return this.shape(matched);
    }
    return this.shape(rows.filter((row) => this.matches(row)));
  }

  private shape(result: Row[]): { data: unknown; error: { message: string; code?: string } | null } {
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

function profileRow(overrides: Partial<Row> = {}): Row {
  return {
    id: USER_ID,
    name: 'Ada',
    email: 'ada@example.com',
    bio: null,
    theme: 'system',
    date_format: 'MMM d, yyyy',
    time_format: '12',
    week_starts_on: 1,
    created_at: '2026-11-22T00:00:00.000Z',
    updated_at: '2026-11-22T00:00:00.000Z',
    ...overrides,
  };
}

/** Simulates a database where the profiles table is absent from PostgREST. */
function missingProfilesClient(): SupabaseClient {
  return {
    auth,
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: null,
            error: {
              code: 'PGRST205',
              message: "Could not find the table 'public.profiles' in the schema cache",
            },
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  resend: vi.fn(),
  signOut: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
};

let tables: Record<string, Row[]>;
let failDb = false;

beforeEach(() => {
  tables = { profiles: [] };
  failDb = false;
  (globalThis as unknown as { window: unknown }).window = {
    location: { origin: 'https://app.example' },
  };
  auth.signUp.mockResolvedValue({ data: { user: AUTH_USER, session: SESSION }, error: null });
  auth.signInWithPassword.mockResolvedValue({
    data: { user: AUTH_USER, session: SESSION },
    error: null,
  });
  auth.getUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null });
  auth.getSession.mockResolvedValue({ data: { session: SESSION }, error: null });
  auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  auth.updateUser.mockResolvedValue({ data: { user: AUTH_USER }, error: null });
  auth.resend.mockResolvedValue({ data: {}, error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockResolvedValue({
    data: { session: SESSION, user: AUTH_USER },
    error: null,
  });
  auth.verifyOtp.mockResolvedValue({
    data: { session: SESSION, user: AUTH_USER },
    error: null,
  });
  vi.mocked(getSupabase).mockReturnValue({
    auth,
    from: (table: string) => new FakeQuery(table, tables),
  } as unknown as SupabaseClient);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  clearAuthVerification();
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('signUp', () => {
  it('creates the profile and returns the user without a token', async () => {
    const result = await signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' });
    expect(result).not.toHaveProperty('token');
    expect(result.user.name).toBe('Ada');
    expect(tables.profiles).toHaveLength(1);
    expect(tables.profiles[0].email).toBe('ada@example.com');
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'secret12',
      options: {
        data: { name: 'Ada' },
        emailRedirectTo: 'https://app.example/login?confirmed=1',
      },
    });
  });

  it('throws email_confirmation_required when there is no session yet', async () => {
    auth.signUp.mockResolvedValue({ data: { user: AUTH_USER, session: null }, error: null });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'email_confirmation_required' });
    expect(tables.profiles).toHaveLength(0);
  });

  it('reports a duplicate email as a validation error', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 422, message: 'User already registered' },
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'validation_error' });
  });

  it('explains the built-in email limit in plain language when Supabase rate-limits the confirmation email', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: AUTH_USER, session: null },
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toThrow(/only sends 2 emails per hour/);
  });

  it('detects an existing account when Supabase hides it behind an empty identities list', async () => {
    auth.signUp.mockResolvedValue({
      data: { user: { ...AUTH_USER, identities: [] }, session: null },
      error: null,
    });
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toMatchObject({ code: 'account_exists' });
  });

  it('uses NEXT_PUBLIC_SITE_URL for the confirmation link when configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://orb.example/');
    await signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' });
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          emailRedirectTo: 'https://orb.example/login?confirmed=1',
        }),
      }),
    );
  });

  it('keeps the account when the profiles table cannot be written', async () => {
    vi.mocked(getSupabase).mockReturnValue(missingProfilesClient());

    const result = await signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' });

    expect(result.user).toMatchObject({ id: USER_ID, email: 'ada@example.com', name: 'Ada' });
    expect(result.profileError?.message).toContain('public.profiles');
  });

  it('rejects an invalid email before calling Supabase', async () => {
    await expect(
      signUp({ name: 'Ada', email: 'not-an-email', password: 'secret12' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it('rejects a missing name before calling Supabase', async () => {
    await expect(
      signUp({ name: '', email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it('rejects a weak password before calling Supabase', async () => {
    await expect(
      signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret1' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it('normalizes the email to lowercase so the same address always matches', async () => {
    await signUp({ name: 'Ada', email: 'Ada@Example.COM', password: 'secret12' });
    expect(auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ada@example.com' }),
    );
  });

  it('surfaces a database failure instead of a fake success', async () => {
    failDb = true;
    const result = await signUp({ name: 'Ada', email: 'ada@example.com', password: 'secret12' });

    /* The account was already created, so the session survives, but the
       failure must still be visible rather than reported as a clean success. */
    expect(result.profileError).toBeInstanceOf(ApiError);
    expect(result.profileError?.message).toBe('database down');
    expect(result.user).toMatchObject({ id: USER_ID, email: 'ada@example.com' });
  });
});

describe('signIn', () => {
  it('returns the user without a token and creates a missing profile', async () => {
    const result = await signIn({ email: 'ada@example.com', password: 'secret12' });
    expect(result).not.toHaveProperty('token');
    expect(result.user.email).toBe('ada@example.com');
    expect(tables.profiles).toHaveLength(1);
  });

  it('keeps a valid session when the profiles table is unavailable', async () => {
    vi.mocked(getSupabase).mockReturnValue(missingProfilesClient());

    const result = await signIn({ email: 'ada@example.com', password: 'secret12' });

    expect(result.user).toMatchObject({ id: USER_ID, email: 'ada@example.com', name: 'Ada' });
    expect(result.profileError?.message).toContain('public.profiles');
  });

  it('creates only one profile when sign-ins race', async () => {
    await Promise.all([
      signIn({ email: 'ada@example.com', password: 'secret12' }),
      signIn({ email: 'ada@example.com', password: 'secret12' }),
    ]);

    expect(tables.profiles).toHaveLength(1);
  });

  it('distinguishes an unconfirmed email from a wrong password', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 400, message: 'Email not confirmed' },
    });
    await expect(signIn({ email: 'ada@example.com', password: 'secret12' })).rejects.toMatchObject({
      code: 'email_confirmation_required',
    });

    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 400, message: 'Invalid login credentials' },
    });
    await expect(signIn({ email: 'ada@example.com', password: 'wrongpass' })).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
  });

  it('answers an unknown email with the same safe message as a wrong password', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 400, message: 'Invalid login credentials' },
    });
    await expect(
      signIn({ email: 'nobody@example.com', password: 'secret12' }),
    ).rejects.toThrow('Invalid email or password.');
  });

  it('explains a rate-limited sign-in plainly instead of passing the raw error through', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 429, message: 'Too many requests' },
    });
    await expect(
      signIn({ email: 'ada@example.com', password: 'secret12' }),
    ).rejects.toThrow(/Too many attempts/);
  });

  it('rejects empty credentials before calling Supabase', async () => {
    await expect(signIn({ email: '', password: '' })).rejects.toBeInstanceOf(ValidationError);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe('getAuthUser', () => {
  it('returns the auth record without touching the profile table', async () => {
    const user = await getAuthUser();
    expect(user).toEqual({
      id: USER_ID,
      email: 'ada@example.com',
      name: 'Ada',
      newEmail: null,
    });
    expect(tables.profiles).toHaveLength(0);
  });

  it('returns null when there is no valid session', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Auth session missing' } });
    expect(await getAuthUser()).toBeNull();
  });

  it('exposes a pending new email while a secure email change is half-confirmed', async () => {
    auth.getUser.mockResolvedValue({
      data: { user: { ...AUTH_USER, new_email: 'new@example.com' } },
      error: null,
    });
    const user = await getAuthUser();
    expect(user?.email).toBe('ada@example.com');
    expect(user?.newEmail).toBe('new@example.com');
  });

  it('shares one in-flight request between concurrent callers', async () => {
    const [first, second] = await Promise.all([getAuthUser(), getAuthUser()]);
    expect(auth.getUser).toHaveBeenCalledTimes(1);
    expect(first).toEqual(second);
  });

  it('marks the session verified only when a user is found', async () => {
    expect(wasAuthVerifiedRecently()).toBe(false);
    await getAuthUser();
    expect(wasAuthVerifiedRecently()).toBe(true);

    clearAuthVerification();
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Auth session missing' } });
    expect(await getAuthUser()).toBeNull();
    expect(wasAuthVerifiedRecently()).toBe(false);
  });
});

describe('getCurrentUser', () => {
  it('returns null when nobody is signed in', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Auth session missing' } });
    expect(await getCurrentUser()).toBeNull();
  });

  it('returns null when the session has expired', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'JWT expired' } });
    expect(await getCurrentUser()).toBeNull();
  });

  it('returns the existing profile', async () => {
    tables.profiles = [profileRow()];
    const user = await getCurrentUser();
    expect(user?.email).toBe('ada@example.com');
  });

  it('syncs the stored email when the auth email changed', async () => {
    tables.profiles = [profileRow({ email: 'old@example.com' })];
    const user = await getCurrentUser();
    expect(user?.email).toBe('ada@example.com');
    expect(tables.profiles[0].email).toBe('ada@example.com');
  });
});

describe('getProfileForAuthUser', () => {
  const authUser = { id: USER_ID, email: 'ada@example.com', name: 'Ada', newEmail: null };

  it('shares one in-flight load between concurrent callers', async () => {
    tables.profiles = [profileRow()];
    const [first, second] = await Promise.all([
      getProfileForAuthUser(authUser),
      getProfileForAuthUser(authUser),
    ]);
    expect(first).toBe(second);
    expect(first.email).toBe('ada@example.com');
  });

  it('loads fresh again once the shared request has settled', async () => {
    tables.profiles = [profileRow()];
    const first = await getProfileForAuthUser(authUser);
    const second = await getProfileForAuthUser(authUser);
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
  });

  it('logs a profile load failure without including the user email', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(getSupabase).mockReturnValue(missingProfilesClient());

    await expect(
      getProfileForAuthUser({ id: USER_ID, email: 'ada@example.com', name: 'Ada', newEmail: null }),
    ).rejects.toMatchObject({ code: 'database_error' });

    expect(warn.mock.calls.join(' ')).toContain('public.profiles');
    expect(warn.mock.calls.join(' ')).not.toContain('ada@example.com');
    warn.mockRestore();
  });
});

describe('requestPasswordReset', () => {
  it('points the reset email at the reset-password page', async () => {
    await requestPasswordReset('ada@example.com');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ada@example.com', {
      redirectTo: 'https://app.example/reset-password',
    });
  });

  it('explains the built-in email limit in plain language when Supabase rate-limits the reset email', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    await expect(requestPasswordReset('ada@example.com')).rejects.toThrow(/only sends 2 emails per hour/);
  });

  it('succeeds silently for an unknown email so the address is never revealed', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await expect(requestPasswordReset('nobody@example.com')).resolves.toBeUndefined();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
  });
});

describe('exchangeAuthCode', () => {
  it('exchanges the code from an email link', async () => {
    await exchangeAuthCode('some-code');
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('some-code');
  });

  it('throws a readable error for an invalid or expired link', async () => {
    auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'invalid code' },
    });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await expect(exchangeAuthCode('stale-code')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('verifyEmailLink', () => {
  it('verifies a token_hash link with its type', async () => {
    await verifyEmailLink('token-hash', 'recovery');
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'token-hash', type: 'recovery' });
  });

  it('accepts the email_change type used by secure email change', async () => {
    await verifyEmailLink('token-hash', 'email_change');
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'token-hash', type: 'email_change' });
  });

  it('rejects an empty token before calling Supabase', async () => {
    await expect(verifyEmailLink('   ', 'signup')).rejects.toThrow(/missing its token/);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it('rejects an unknown link type before calling Supabase', async () => {
    await expect(verifyEmailLink('token-hash', 'not-a-type')).rejects.toBeInstanceOf(ApiError);
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });

  it('turns a stale token into a readable error', async () => {
    auth.verifyOtp.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Token has expired or is invalid' },
    });
    await expect(verifyEmailLink('stale-hash', 'signup')).rejects.toThrow(/invalid or has expired/);
  });
});

describe('updatePassword', () => {
  it('updates the password for the recovery session', async () => {
    await updatePassword('newpass1');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'newpass1' });
  });

  it('refuses without a session (expired reset link)', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(updatePassword('newpass1')).rejects.toBeInstanceOf(UnauthenticatedError);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('revokes other sessions so the old password stops working everywhere', async () => {
    await updatePassword('newpass1');
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it('lets the user sign in with the new password afterwards', async () => {
    await updatePassword('newpass1');
    const result = await signIn({ email: 'ada@example.com', password: 'newpass1' });
    expect(result.user.email).toBe('ada@example.com');
  });
});

describe('changePassword', () => {
  it('checks the current password before changing it', async () => {
    await changePassword({ currentPassword: 'secret12', newPassword: 'newpass1' });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'secret12',
    });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'newpass1' });
  });

  it('rejects a wrong current password and changes nothing', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 400, message: 'Invalid login credentials' },
    });
    await expect(
      changePassword({ currentPassword: 'wrongpass', newPassword: 'newpass1' }),
    ).rejects.toMatchObject({ code: 'invalid_credentials' });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('rejects a new password identical to the current one', async () => {
    await expect(
      changePassword({ currentPassword: 'samepass', newPassword: 'samepass' }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('revokes other sessions so the old password stops working everywhere', async () => {
    await changePassword({ currentPassword: 'secret12', newPassword: 'newpass1' });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
  });
});

describe('requestEmailChange', () => {
  it('sends the confirmation to the new address', async () => {
    await requestEmailChange('new@example.com');
    expect(auth.updateUser).toHaveBeenCalledWith(
      { email: 'new@example.com' },
      { emailRedirectTo: 'https://app.example/settings?email_changed=1' },
    );
  });

  it('rejects the current email, case-insensitively', async () => {
    await expect(requestEmailChange('ADA@example.com')).rejects.toMatchObject({
      code: 'validation_error',
    });
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('requires a signed-in user', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(requestEmailChange('new@example.com')).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});

describe('resendConfirmationEmail', () => {
  it('re-sends the sign-up confirmation with the login redirect', async () => {
    await resendConfirmationEmail('ada@example.com');
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'ada@example.com',
      options: { emailRedirectTo: 'https://app.example/login?confirmed=1' },
    });
  });

  it('reports an already-confirmed email as a validation error', async () => {
    auth.resend.mockResolvedValue({ data: {}, error: { message: 'Email already confirmed' } });
    await expect(resendConfirmationEmail('ada@example.com')).rejects.toMatchObject({
      code: 'validation_error',
    });
  });

  it('explains the built-in email limit in plain language when Supabase rate-limits the resend', async () => {
    auth.resend.mockResolvedValue({
      data: {},
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    await expect(resendConfirmationEmail('ada@example.com')).rejects.toThrow(/only sends 2 emails per hour/);
  });

  it('explains the team-only delivery rule when the address is not on the project team', async () => {
    auth.resend.mockResolvedValue({
      data: {},
      error: { code: 'email_address_not_authorized', message: 'Email address not authorized' },
    });
    await expect(resendConfirmationEmail('ada@example.com')).rejects.toThrow(
      /only sends to email addresses on this project's team/,
    );
  });
});

describe('signOut', () => {
  it('signs the user out through Supabase Auth', async () => {
    await signOut();
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });

  it('surfaces a sign-out failure as an ApiError', async () => {
    auth.signOut.mockResolvedValue({ error: { message: 'boom' } });
    await expect(signOut()).rejects.toBeInstanceOf(ApiError);
  });

  it('forgets the recent verification so the next check hits the network', async () => {
    await getAuthUser();
    expect(wasAuthVerifiedRecently()).toBe(true);
    await signOut();
    expect(wasAuthVerifiedRecently()).toBe(false);
  });
});

describe('updateCurrentUser', () => {
  it('updates the profile fields and returns the mapped user', async () => {
    const updated = await updateCurrentUser({ name: 'Ada Lovelace', theme: 'dark', weekStartsOn: 0 });
    expect(updated.name).toBe('Ada Lovelace');
    expect(updated.theme).toBe('dark');
    expect(updated.weekStartsOn).toBe(0);
    expect(updated.email).toBe('ada@example.com');
    expect(tables.profiles).toHaveLength(1);
  });

  it('rejects an invalid week start', async () => {
    await expect(updateCurrentUser({ weekStartsOn: 2 as 0 | 1 })).rejects.toBeInstanceOf(ValidationError);
  });

  it('throws UnauthenticatedError when nobody is signed in', async () => {
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(updateCurrentUser({ name: 'Ada' })).rejects.toBeInstanceOf(UnauthenticatedError);
  });
});
