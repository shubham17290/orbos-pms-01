import { describe, expect, it } from 'vitest';
import { loginErrorTarget, parseAuthLinkError, stripAuthLinkError } from './auth-links';

describe('parseAuthLinkError', () => {
  it('reads the error code from the hash, as Supabase redirects it', () => {
    expect(
      parseAuthLinkError(
        'http://localhost:3000/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
      ),
    ).toBe('otp_expired');
  });

  it('falls back to the bare error name when there is no error_code', () => {
    expect(parseAuthLinkError('http://localhost:3000/#error=access_denied')).toBe('access_denied');
  });

  it('reads the auth_error query param AppShell carries to /login', () => {
    expect(parseAuthLinkError('http://localhost:3000/login?auth_error=otp_expired')).toBe('otp_expired');
  });

  it('prefers the hash over the query param', () => {
    expect(
      parseAuthLinkError('http://localhost:3000/login?auth_error=other#error_code=otp_expired'),
    ).toBe('otp_expired');
  });

  it('returns null for a clean URL and for a valid code link', () => {
    expect(parseAuthLinkError('http://localhost:3000/login')).toBeNull();
    expect(parseAuthLinkError('http://localhost:3000/login?confirmed=1')).toBeNull();
    expect(parseAuthLinkError('http://localhost:3000/login?code=abc123')).toBeNull();
    expect(parseAuthLinkError('http://localhost:3000/dashboard')).toBeNull();
  });
});

describe('loginErrorTarget', () => {
  it('builds the /login URL carrying the error code', () => {
    expect(loginErrorTarget('otp_expired')).toBe('/login?auth_error=otp_expired');
    expect(loginErrorTarget('access denied')).toBe('/login?auth_error=access%20denied');
  });
});

describe('stripAuthLinkError', () => {
  it('removes the error hash and the auth_error param, keeping the rest', () => {
    expect(
      stripAuthLinkError(
        'http://localhost:3000/#error=access_denied&error_code=otp_expired',
      ),
    ).toBe('/');
    expect(stripAuthLinkError('http://localhost:3000/login?auth_error=otp_expired')).toBe('/login');
    expect(
      stripAuthLinkError('http://localhost:3000/login?confirmed=1&auth_error=otp_expired'),
    ).toBe('/login?confirmed=1');
    expect(stripAuthLinkError('http://localhost:3000/login?confirmed=1')).toBe('/login?confirmed=1');
  });
});
