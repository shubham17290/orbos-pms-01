/**
 * Typed API errors. Every service throws one of these (never a bare string or
 * a raw PostgREST error) so callers can distinguish "not found" from
 * "invalid input" from "not signed in" by `code`, and show `message` to the
 * user as-is.
 */
export type ApiErrorCode =
  | 'unauthenticated'
  | 'not_found'
  | 'validation_error'
  | 'configuration_error'
  | 'database_error'
  | 'email_confirmation_required'
  | 'account_exists'
  | 'invalid_credentials'
  | 'unknown_error';

export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export class NotFoundError extends ApiError {
  constructor(resource: string, id?: string) {
    super('not_found', id ? `${resource} not found: ${id}` : `${resource} not found`);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends ApiError {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super('validation_error', message);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export class UnauthenticatedError extends ApiError {
  constructor(message = 'You must be signed in to do that.') {
    super('unauthenticated', message);
    this.name = 'UnauthenticatedError';
  }
}
