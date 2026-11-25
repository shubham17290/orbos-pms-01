/**
 * Supabase reports a bad/expired email link by redirecting to the Site URL
 * with `#error=access_denied&error_code=otp_expired` in the hash, and
 * AppShell carries that error to /login as `?auth_error=<code>`. The parsing
 * lives here as pure functions so the exact behaviour the user hit — an
 * expired link landing on a bare login page — can be unit-tested without a
 * browser or a Supabase project.
 */

/** Returns the auth-link error code carried by a URL, or null when there is none. */
export function parseAuthLinkError(href: string): string | null {
  const url = new URL(href);
  const hashParams = new URLSearchParams(url.hash.slice(1));
  return hashParams.get('error_code') ?? hashParams.get('error') ?? url.searchParams.get('auth_error');
}

/** The /login URL that carries an auth-link error code. */
export function loginErrorTarget(errorCode: string): string {
  return `/login?auth_error=${encodeURIComponent(errorCode)}`;
}

/** Returns the URL with any auth-link error (hash and `auth_error` param) removed. */
export function stripAuthLinkError(href: string): string {
  const url = new URL(href);
  url.hash = '';
  url.searchParams.delete('auth_error');
  return `${url.pathname}${url.search}`;
}
