import { requireUserId } from '../lib/current-user';
import { ApiError } from '../lib/errors';
import { getSupabase } from '../lib/supabase';
import {
  emailSchema,
  parseInput,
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

export interface SignInInput {
  email: string;
  password: string;
}

export interface ProfilePatch {
  name?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  theme?: User['theme'];
  dateFormat?: string;
  timeFormat?: string;
  weekStartsOn?: 0 | 1;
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
 */
async function ensureProfile(userId: string, fallback: { name: string; email: string }): Promise<User> {
  const existing = await fetchProfile(userId);
  if (existing) return existing;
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

export async function signUp(input: SignUpInput): Promise<{ user: User; token: string }> {
  const values = parseInput(signUpSchema, input, 'Sign up');
  const { data, error } = await getSupabase().auth.signUp({
    email: values.email,
    password: values.password,
    options: { data: { name: values.name } },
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
  if (!data.session) {
    // Email confirmation is enabled on the Supabase project: the account
    // exists, but there is no session until the user confirms via email.
    throw new ApiError(
      'email_confirmation_required',
      'Check your email to confirm your account, then sign in.',
    );
  }
  const user = await ensureProfile(data.user.id, { name: values.name, email: values.email });
  return { user, token: data.session.access_token };
}

export async function signIn(input: SignInInput): Promise<{ user: User; token: string }> {
  const values = parseInput(signInSchema, input, 'Sign in');
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: values.email,
    password: values.password,
  });
  if (error) {
    if (error.status === 400) {
      throw new ApiError('invalid_credentials', 'Invalid email or password.');
    }
    throw toApiError(error);
  }
  if (!data.user || !data.session) {
    throw new ApiError('unknown_error', 'Could not sign you in. Please try again.');
  }
  const email = data.user.email ?? values.email;
  const user = await ensureProfile(data.user.id, {
    name: displayNameFromAuth(data.user.user_metadata, email),
    email,
  });
  return { user, token: data.session.access_token };
}

export async function getCurrentUser(): Promise<User | null> {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) return null;
  const email = data.user.email ?? '';
  return ensureProfile(data.user.id, {
    name: displayNameFromAuth(data.user.user_metadata, email),
    email,
  });
}

export async function updateCurrentUser(patch: ProfilePatch): Promise<User> {
  const values = parseInput(profilePatchSchema, patch, 'Profile');
  const userId = await requireUserId();
  const { data: auth } = await getSupabase().auth.getUser();
  const email = auth.user?.email ?? '';
  await ensureProfile(userId, {
    name: displayNameFromAuth(auth.user?.user_metadata, email),
    email,
  });
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (values.name !== undefined) update.name = values.name;
  if (values.bio !== undefined) update.bio = values.bio;
  if (values.avatarUrl !== undefined) update.avatar_url = values.avatarUrl;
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
  const { error } = await getSupabase().auth.resetPasswordForEmail(address);
  if (error) throw toApiError(error);
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut();
  if (error) throw toApiError(error);
}
