import type { PostgrestError } from '@supabase/supabase-js';
import { ApiError } from '../lib/errors';

export {
  ApiError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from '../lib/errors';
export type { ApiErrorCode } from '../lib/errors';

/** Wraps any thrown/returned error in a typed `ApiError` (pass-through for `ApiError`). */
export function toApiError(error: unknown, fallback = 'Something went wrong.'): ApiError {
  if (error instanceof ApiError) return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const { message } = error as { message: unknown };
    if (typeof message === 'string' && message) {
      return new ApiError('database_error', message);
    }
  }
  return new ApiError('unknown_error', fallback);
}

export function unwrap<T>(result: { data: T | null; error: PostgrestError | null }): T {
  if (result.error) {
    throw toApiError(result.error);
  }
  if (result.data === null) {
    throw new ApiError('database_error', 'The server returned no data.');
  }
  return result.data;
}

export function ensureOk(result: { error: PostgrestError | null }): void {
  if (result.error) {
    throw toApiError(result.error);
  }
}
