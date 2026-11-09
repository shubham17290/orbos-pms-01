import type { PostgrestError } from '@supabase/supabase-js';

export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) {
    throw new Error(result.error.message);
  }
  if (result.data === null) {
    throw new Error('The server returned no data.');
  }
  return result.data;
}

export function ensureOk(result: { error: PostgrestError | null }): void {
  if (result.error) {
    throw new Error(result.error.message);
  }
}
