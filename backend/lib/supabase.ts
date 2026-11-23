import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ApiError } from './errors';

let client: SupabaseClient | null = null;

/**
 * Returns the shared Supabase client. Throws a clear configuration error when
 * the required environment variables are missing instead of failing later
 * with a cryptic client error.
 */
export function getSupabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new ApiError(
        'configuration_error',
        'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and ' +
          'NEXT_PUBLIC_SUPABASE_ANON_KEY, then restart the app.',
      );
    }
    client = createClient(url, anonKey);
  }
  return client;
}
