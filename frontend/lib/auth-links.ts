/**
 * Helpers for the email-link landing pages.
 *
 * Supabase can deliver a link in three shapes:
 *   - implicit hash: `#access_token=...` (parsed by supabase-js itself)
 *   - PKCE code:     `?code=...` (exchanged explicitly)
 *   - token hash:    `?token_hash=...&type=...` (verified with `verifyOtp`)
 *
 * These helpers only read and clean the URL; they never touch the network, so
 * the routing decision (e.g. "is this an email-change link?") can be unit
 * tested without a browser.
 */

export interface EmailLinkParams {
  tokenHash: string | null;
  type: string | null;
  code: string | null;
  emailChanged: boolean;
  /** `error_code` / `error` from the hash, or `auth_error` carried in the query. */
  errorCode: string | null;
  errorDescription: string | null;
}

export function readEmailLink(search: string, hash: string): EmailLinkParams {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  return {
    tokenHash: query.get('token_hash'),
    type: query.get('type'),
    code: query.get('code'),
    emailChanged: query.get('email_changed') === '1',
    errorCode: fragment.get('error_code') ?? fragment.get('error') ?? query.get('auth_error'),
    errorDescription: fragment.get('error_description'),
  };
}

/**
 * True when the URL is an email-change confirmation. `/settings` uses this to
 * let the page verify the link before the auth guard redirects a
 * not-yet-signed-in visitor to `/login` (which would drop the token).
 */
export function isEmailChangeLink(link: EmailLinkParams): boolean {
  if (link.errorCode) return false;
  if (link.tokenHash) return link.type === 'email_change';
  if (link.code) return link.emailChanged || link.type === 'email_change';
  return false;
}

const AUTH_PARAMS = [
  'token_hash',
  'type',
  'code',
  'email_changed',
  'auth_error',
  'error',
  'error_code',
  'error_description',
  'confirmed',
];

/**
 * Returns the query string with all auth-link parameters removed, preserving
 * anything unrelated. Used after a link is handled so a refresh cannot replay
 * a consumed token (which would look like an expired link).
 */
export function stripAuthParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of AUTH_PARAMS) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
