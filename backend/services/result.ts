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
  if (error && typeof error === 'object') {
    const friendly = emailDeliveryMessage(error as { code?: unknown; status?: unknown; message?: unknown });
    if (friendly) return new ApiError('database_error', friendly);
    if ((error as { status?: unknown }).status === 429) {
      return new ApiError('database_error', 'Too many attempts. Wait a moment and try again.');
    }
    if ('message' in error) {
      const { message } = error as { message: unknown };
      if (typeof message === 'string' && message) {
        return new ApiError('database_error', message);
      }
    }
  }
  return new ApiError('unknown_error', fallback);
}

/**
 * Supabase's built-in email service is only for trying out Auth: it sends
 * 2 emails per hour across the whole project, and only to addresses on the
 * project's team (Supabase docs, "Test auth flows"). Its raw errors —
 * "email rate limit exceeded" and "Email address not authorized" — tell the
 * user nothing actionable, so translate the two known delivery failures into
 * plain language with the remedy. Covers every email-sending flow (sign-up,
 * resend, password reset, email change) because they all go through
 * `toApiError`.
 */
function emailDeliveryMessage(error: { code?: unknown; status?: unknown; message?: unknown }): string | null {
  const code = typeof error.code === 'string' ? error.code.toLowerCase() : '';
  const message = typeof error.message === 'string' ? error.message.toLowerCase() : '';
  const rateLimited =
    code === 'over_email_send_rate_limit' ||
    message.includes('over_email_send_rate_limit') ||
    message.includes('email rate limit') ||
    (error.status === 429 && message.includes('email'));
  if (rateLimited) {
    return (
      "Supabase's built-in email service only sends 2 emails per hour for the whole project, and that limit is reached. " +
      'Wait a little while and try again — or set up custom SMTP in the Supabase dashboard (Authentication → Settings) to send without this limit.'
    );
  }
  const notAuthorized =
    code === 'email_address_not_authorized' ||
    message.includes('email_address_not_authorized') ||
    (message.includes('not authorized') && message.includes('email'));
  if (notAuthorized) {
    return (
      "Supabase's built-in email service only sends to email addresses on this project's team. " +
      'Add this address to the project team, or set up custom SMTP in the Supabase dashboard (Authentication → Settings) to send to any address.'
    );
  }
  return null;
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
