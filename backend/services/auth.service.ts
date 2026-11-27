import { ApiError, UnauthenticatedError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  changePasswordSchema,
  emailSchema,
  parseInput,
  passwordSchema,
  profilePatchSchema,
  signInSchema,
  signUpSchema,
} from '../lib/validation';
import type { User } from '../types/planner';
import { mapProfile, type ProfileRow } from './mappers';
import { toApiError, unwrap } from './result';

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

/** The auth record behind a session, without the app profile row. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /**
   * Set while an email change is waiting for the second confirmation
   * (Supabase's "secure email change" asks both the current and the new
   * address to confirm). Null when no change is pending.
   */
  newEmail: string | null;
}

/** Link types Supabase can put in an email-link `type` parameter. */
export type EmailLinkType =
  | 'signup'
  | 'invite'
  | 'magiclink'
  | 'recovery'
  | 'email_change'
  | 'email';

const EMAIL_LINK_TYPES: EmailLinkType[] = [
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
  'email',
];

export interface SignInInput {
  email: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
}

export interface ProfilePatch {
  name?: string;
  bio?: string | null;
  theme?: User['theme'];
  dateFormat?: string;
  timeFormat?: string;
  weekStartsOn?: 0 | 1;
}

/**
 * Absolute URL for an in-app auth landing page (password reset, email
 * confirmation, email change). Supabase email links point here, and the page
 * itself exchanges the `?code=` from the link for a session. Returns
 * undefined outside the browser (tests, server), where Supabase falls back
 * to the project's Site URL.
 *
 * NOTE: these URLs must be allowlisted in the Supabase dashboard under
 * Authentication -> URL Configuration -> Redirect URLs, e.g.
 * `https://your-app.example/reset-password`.
 */
function authRedirectUrl(path: string): string | undefined {
  /* A configured public site URL wins: preview deployments and custom domains
     then all send links to the canonical host that Supabase has allowlisted.
     Without it, fall back to the origin the user is browsing. */
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  if (configured) return `${configured}${path}`;
  if (typeof window === 'undefined') return undefined;
  return `${window.location.origin}${path}`;
}

async function fetchProfile(userId: string): Promise<User | null> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw toApiError(error);
  return data ? mapProfile(data as ProfileRow) : null;
}

/**
 * Returns the user's profile row, creating it from their auth record when it
 * does not exist yet (e.g. first sign-in after confirming their email).
 * Also keeps the stored email in sync with the auth record, so a confirmed
 * email change shows up in the profile without a separate update.
 */
async function ensureProfile(userId: string, fallback: { name: string; email: string }): Promise<User> {
  const existing = await fetchProfile(userId);
  if (existing) {
    if (fallback.email && existing.email !== fallback.email) {
      const { error } = await getSupabase()
        .from('profiles')
        .update({ email: fallback.email, updated_at: new Date().toISOString() })
        .eq('id', userId);
      if (!error) return { ...existing, email: fallback.email };
      // A stale stored email is cosmetic; never fail sign-in over it.
    }
    return existing;
  }
  const row = unwrap(
    await getSupabase()
      .from('profiles')
      .upsert({ id: userId, name: fallback.name, email: fallback.email }, { onConflict: 'id' })
      .select('*')
      .single(),
  ) as ProfileRow;
  return mapProfile(row);
}

function displayNameFromAuth(metadata: Record<string, unknown> | undefined, email: string): string {
  const name = metadata?.name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  return email.split('@')[0] || 'User';
}

/**
 * Builds a usable User from the verified auth record alone. Used when the
 * profile row cannot be loaded so a database problem never invalidates a
 * valid Supabase session. Ownership always comes from `auth.user.id`.
 */
function userFromAuth(authUser: AuthUser): User {
  const now = new Date().toISOString();
  return {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email,
    bio: null,
    theme: 'system',
    dateFormat: 'MMM d, yyyy',
    timeFormat: '12',
    weekStartsOn: 1,
    createdAt: now,
    updatedAt: now,
  };
}

/** Logs a profile failure with its code and message, never with user data. */
function logProfileFailure(stage: string, error: unknown): ApiError {
  const apiError = toApiError(error);
  console.warn(`[orb-os] profile ${stage} failed: ${apiError.code}: ${apiError.message}`);
  return apiError;
}

export async function signUp(input: SignUpInput): Promise<{ user: User; profileError?: ApiError }> {
  const values = parseInput(signUpSchema, input, 'Sign up');
  const { data, error } = await getSupabase().auth.signUp({
    email: values.email,
    password: values.password,
    options: {
      data: { name: values.name },
      emailRedirectTo: authRedirectUrl('/login?confirmed=1'),
    },
  });
  if (error) {
    if (error.status === 422 || error.message.toLowerCase().includes('already registered')) {
      throw new ApiError('validation_error', 'An account with this email already exists.');
    }
    throw toApiError(error);
  }
  if (!data.user) {
    throw new ApiError('unknown_error', 'Could not create your account. Please try again.');
  }
  /* With email confirmation on, Supabase deliberately returns a fake user
     with no identities (and sends no email) when the address is already
     registered. Telling the user to "check your inbox" would be a lie. */
  const identities = data.user.identities ?? [];
  if (identities.length === 0) {
    throw new ApiError(
      'account_exists',
      'An account with this email already exists. Sign in, or reset your password if you have forgotten it.',
    );
  }
  if (!data.session) {
    // Email confirmation is enabled on the Supabase project: the account
    // exists, but there is no session until the user confirms via email.
    throw new ApiError(
      'email_confirmation_required',
      'Check your email to confirm your account, then sign in.',
    );
  }
  const authUser: AuthUser = {
    id: data.user.id,
    email: values.email,
    name: values.name,
    newEmail: null,
  };
  try {
    const user = await ensureProfile(authUser.id, { name: authUser.name, email: authUser.email });
    return { user };
  } catch (error) {
    /* The account and session already exist: a profile table problem must
       not turn a successful sign-up into a login failure. */
    return { user: userFromAuth(authUser), profileError: logProfileFailure('creation', error) };
  }
}

export async function signIn(input: SignInInput): Promise<{ user: User; profileError?: ApiError }> {
  const values = parseInput(signInSchema, input, 'Sign in');
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: values.email,
    password: values.password,
  });
  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes('not confirmed')) {
      throw new ApiError(
        'email_confirmation_required',
        'Confirm your email first — check your inbox for the confirmation link, then sign in.',
      );
    }
    if (error.status === 400) {
      throw new ApiError('invalid_credentials', 'Invalid email or password.');
    }
    throw toApiError(error);
  }
  if (!data.user || !data.session) {
    throw new ApiError('unknown_error', 'Could not sign you in. Please try again.');
  }
  const email = data.user.email ?? values.email;
  const authUser: AuthUser = {
    id: data.user.id,
    email,
    name: displayNameFromAuth(data.user.user_metadata, email),
    newEmail: null,
  };
  try {
    const user = await ensureProfile(authUser.id, { name: authUser.name, email: authUser.email });
    return { user };
  } catch (error) {
    /* Session-first validation: a valid session stays valid even when the
       profile row cannot be read or created. The caller can recover later. */
    return { user: userFromAuth(authUser), profileError: logProfileFailure('sign-in', error) };
  }
}

/**
 * Returns the signed-in auth record, or null when there is no valid session.
 *
 * This deliberately does not touch the `profiles` table: email-link landing
 * pages use it to decide whether a link produced a session, so a missing
 * profile (e.g. migrations not applied yet) must not look like an expired
 * link. Use `getCurrentUser` when the app profile itself is needed.
 *
 * Concurrent callers share one in-flight `getUser` request (AppShell and
 * the profile menu both check on every load), so a page load costs one
 * round-trip instead of two. Only the in-flight promise is shared; a
 * resolved result is never reused.
 */
let authUserInflight: Promise<AuthUser | null> | null = null;

/** When the last `getAuthUser` call confirmed a session, in epoch ms. */
let lastVerifiedAt = 0;

/**
 * True when a session was verified recently (default: within the last
 * minute). The shell uses this to skip a redundant re-check on in-app
 * navigation and right after sign-in; a hard refresh always re-validates.
 * A revoked session is still caught within the window, and the data layer
 * (RLS + per-call session checks) enforces access in the meantime.
 */
export function wasAuthVerifiedRecently(maxAgeMs = 60_000): boolean {
  return lastVerifiedAt > 0 && Date.now() - lastVerifiedAt < maxAgeMs;
}

/** Forgets a recent verification (sign-out, or a session that just died). */
export function clearAuthVerification(): void {
  lastVerifiedAt = 0;
}

export async function getAuthUser(): Promise<AuthUser | null> {
  if (authUserInflight) return authUserInflight;
  const pending = (async (): Promise<AuthUser | null> => {
    const { data, error } = await getSupabase().auth.getUser();
    if (error || !data.user) return null;
    const email = data.user.email ?? '';
    return {
      id: data.user.id,
      email,
      name: displayNameFromAuth(data.user.user_metadata, email),
      newEmail: data.user.new_email ?? null,
    };
  })();
  authUserInflight = pending;
  try {
    const authUser = await pending;
    if (authUser) lastVerifiedAt = Date.now();
    return authUser;
  } finally {
    if (authUserInflight === pending) authUserInflight = null;
  }
}

/**
 * Loads (creating if needed) the profile for an already-verified auth user.
 * Concurrent loads for the same user share one in-flight request.
 */
const profileInflight = new Map<string, Promise<User>>();

export async function getProfileForAuthUser(authUser: AuthUser): Promise<User> {
  const shared = profileInflight.get(authUser.id);
  if (shared) return shared;
  const pending = (async (): Promise<User> => {
    try {
      return await ensureProfile(authUser.id, { name: authUser.name, email: authUser.email });
    } catch (error) {
      logProfileFailure('load', error);
      throw error;
    }
  })();
  profileInflight.set(authUser.id, pending);
  try {
    return await pending;
  } finally {
    if (profileInflight.get(authUser.id) === pending) profileInflight.delete(authUser.id);
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const authUser = await getAuthUser();
  if (!authUser) return null;
  return getProfileForAuthUser(authUser);
}

export async function updateCurrentUser(patch: ProfilePatch): Promise<User> {
  const values = parseInput(profilePatchSchema, patch, 'Profile');
  /* One session check for the whole update: the id and the email come from
     the same `getUser` call instead of validating the JWT twice. */
  const { data: auth } = await getSupabase().auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new UnauthenticatedError();
  const email = auth.user?.email ?? '';
  await ensureProfile(userId, {
    name: displayNameFromAuth(auth.user?.user_metadata, email),
    email,
  });
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.name !== undefined) update.name = values.name;
  if (values.bio !== undefined) update.bio = values.bio;
  if (values.theme !== undefined) update.theme = values.theme;
  if (values.dateFormat !== undefined) update.date_format = values.dateFormat;
  if (values.timeFormat !== undefined) update.time_format = values.timeFormat;
  if (values.weekStartsOn !== undefined) update.week_starts_on = values.weekStartsOn;
  const row = unwrap(
    await getSupabase()
      .from('profiles')
      .update(update)
      .eq('id', userId)
      .select('*')
      .single(),
  ) as ProfileRow;
  return mapProfile(row);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const address = parseInput(emailSchema, email, 'Password reset');
  const { error } = await getSupabase().auth.resetPasswordForEmail(address, {
    redirectTo: authRedirectUrl('/reset-password'),
  });
  if (error) throw toApiError(error);
}

/**
 * Exchanges the `?code=` Supabase appends to an email link (confirmation,
 * password recovery, email change) for a session. Throws a readable error
 * when the link is invalid or expired.
 *
 * The Supabase client also tries to exchange the code from the URL itself
 * when it is created, so a failed explicit exchange may just mean that
 * auto-detection already won the race — in that case a session exists and
 * the exchange counts as done.
 *
 * L13: the session is polled for (default: up to 2 s, checked every 100 ms)
 * instead of a fixed 500 ms wait — on a slow device the session can appear
 * just after a fixed wait, and the function used to throw even though
 * sign-in had succeeded. `timeoutMs` is overridable for tests.
 */
export async function exchangeAuthCode(code: string, timeoutMs = 2000): Promise<void> {
  const { error } = await getSupabase().auth.exchangeCodeForSession(code);
  if (!error) return;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const { data } = await getSupabase().auth.getSession();
    if (data.session) return;
    if (Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new ApiError(
    'validation_error',
    'This link is invalid or has expired. Request a new one and try again.',
  );
}

/**
 * Verifies a `token_hash` email link (the form Supabase recommends for
 * custom email templates: `?token_hash=...&type=signup|recovery|...`).
 * Unlike the PKCE `?code=` flow it carries no browser-bound verifier, so the
 * link works when opened on a different device or browser.
 */
export async function verifyEmailLink(tokenHash: string, type: string): Promise<void> {
  const token = tokenHash.trim();
  if (!token) {
    throw new ApiError('validation_error', 'This link is missing its token. Request a new one and try again.');
  }
  if (!EMAIL_LINK_TYPES.includes(type as EmailLinkType)) {
    throw new ApiError('validation_error', 'This link is not a recognised email link. Request a new one.');
  }
  const { error } = await getSupabase().auth.verifyOtp({
    token_hash: token,
    type: type as EmailLinkType,
  });
  if (error) {
    throw new ApiError(
      'validation_error',
      'This link is invalid or has expired. Request a new one and try again.',
    );
  }
}

/**
 * Sets a new password for the signed-in user. Used by the reset-password
 * page, where the session comes from the recovery link.
 */
export async function updatePassword(password: string): Promise<void> {
  const value = parseInput(passwordSchema, password, 'New password');
  const { data } = await getSupabase().auth.getUser();
  if (!data.user) {
    throw new UnauthenticatedError('Your reset link has expired. Request a new one and try again.');
  }
  const { error } = await getSupabase().auth.updateUser({ password: value });
  if (error) throw toApiError(error);
  await revokeOtherSessions();
}

/**
 * Best-effort: after a password change, sign out every other session so the
 * old password stops working everywhere, not just on this device. Never
 * fails the password change itself.
 */
async function revokeOtherSessions(): Promise<void> {
  try {
    await getSupabase().auth.signOut({ scope: 'others' });
  } catch {
    // Revocation is best-effort; the password is already changed.
  }
}

/**
 * Changes the signed-in user's password. Supabase has no "verify current
 * password" call, so the current password is checked by re-signing in with
 * it — a wrong one fails here, before anything changes.
 */
export async function changePassword(input: ChangePasswordInput): Promise<void> {
  const values = parseInput(changePasswordSchema, input, 'Change password');
  const { data } = await getSupabase().auth.getUser();
  const email = data.user?.email;
  if (!email) throw new UnauthenticatedError();
  const { error: signInError } = await getSupabase().auth.signInWithPassword({
    email,
    password: values.currentPassword,
  });
  if (signInError) {
    if (signInError.status === 400) {
      throw new ApiError('invalid_credentials', 'Your current password is incorrect.');
    }
    throw toApiError(signInError);
  }
  const { error } = await getSupabase().auth.updateUser({ password: values.newPassword });
  if (error) throw toApiError(error);
  await revokeOtherSessions();
}

/**
 * Starts an email change: Supabase sends a confirmation link to the new
 * address, and the auth email only switches once that link is confirmed
 * (the link lands on Settings, which then syncs the profile row).
 *
 * Supabase's secure email change (enabled by default) also sends a link to
 * the current address; both links must be opened before the address changes.
 */
export async function requestEmailChange(newEmail: string): Promise<void> {
  const address = parseInput(emailSchema, newEmail, 'Email change');
  const { data } = await getSupabase().auth.getUser();
  const currentEmail = data.user?.email;
  if (!currentEmail) throw new UnauthenticatedError();
  if (address.toLowerCase() === currentEmail.toLowerCase()) {
    throw new ApiError('validation_error', 'That is already your email address.');
  }
  const { error } = await getSupabase().auth.updateUser(
    { email: address },
    { emailRedirectTo: authRedirectUrl('/settings?email_changed=1') },
  );
  if (error) throw toApiError(error);
}

/** Re-sends the sign-up confirmation email (e.g. the first one never arrived). */
export async function resendConfirmationEmail(email: string): Promise<void> {
  const address = parseInput(emailSchema, email, 'Confirmation email');
  const { error } = await getSupabase().auth.resend({
    type: 'signup',
    email: address,
    options: { emailRedirectTo: authRedirectUrl('/login?confirmed=1') },
  });
  if (error) {
    if (error.message.toLowerCase().includes('already confirmed')) {
      throw new ApiError('validation_error', 'This email is already confirmed. Try signing in.');
    }
    throw toApiError(error);
  }
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut();
  if (error) throw toApiError(error);
  clearAuthVerification();
}
