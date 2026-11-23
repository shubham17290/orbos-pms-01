import { UnauthenticatedError } from './errors';
import { getSupabase } from './supabase';

/**
 * Returns the signed-in user's id, or null when there is no valid session.
 * Uses `auth.getUser()` so the JWT is validated with Supabase rather than
 * trusting a locally stored token.
 */
export async function getCurrentUserId(): Promise<string | null> {
  const { data, error } = await getSupabase().auth.getUser();
  if (error || !data.user) return null;
  return data.user.id;
}

/** Like `getCurrentUserId`, but throws when nobody is signed in. */
export async function requireUserId(): Promise<string> {
  const userId = await getCurrentUserId();
  if (!userId) throw new UnauthenticatedError();
  return userId;
}
