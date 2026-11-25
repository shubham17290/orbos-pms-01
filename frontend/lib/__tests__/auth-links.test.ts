import { describe, expect, it } from 'vitest';
import {
  isEmailChangeLink,
  readEmailLink,
  stripAuthParams,
} from '../auth-links';

describe('readEmailLink', () => {
  it('reads a token_hash link from the query string', () => {
    const link = readEmailLink('?token_hash=abc123&type=recovery', '');
    expect(link).toMatchObject({
      tokenHash: 'abc123',
      type: 'recovery',
      code: null,
      emailChanged: false,
      errorCode: null,
    });
  });

  it('reads a PKCE code and the email_changed marker', () => {
    const link = readEmailLink('?code=xyz&email_changed=1', '');
    expect(link.code).toBe('xyz');
    expect(link.emailChanged).toBe(true);
  });

  it('reads an expired-link error from the hash', () => {
    const link = readEmailLink(
      '',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
    );
    expect(link.errorCode).toBe('otp_expired');
    expect(link.errorDescription).toBe('Email link is invalid');
  });

  it('falls back to the auth_error query param carried by AppShell', () => {
    expect(readEmailLink('?auth_error=otp_expired', '').errorCode).toBe('otp_expired');
  });

  it('accepts search and hash strings with or without their prefix', () => {
    expect(readEmailLink('token_hash=t&type=signup', 'error=access_denied').tokenHash).toBe('t');
    expect(readEmailLink('token_hash=t&type=signup', 'error=access_denied').errorCode).toBe(
      'access_denied',
    );
  });
});

describe('isEmailChangeLink', () => {
  it('recognises a token_hash email_change link', () => {
    expect(
      isEmailChangeLink(readEmailLink('?token_hash=abc&type=email_change', '')),
    ).toBe(true);
  });

  it('recognises a PKCE email-change link', () => {
    expect(isEmailChangeLink(readEmailLink('?code=abc&email_changed=1', ''))).toBe(true);
  });

  it('does not treat a signup confirmation as an email change', () => {
    expect(isEmailChangeLink(readEmailLink('?token_hash=abc&type=signup', ''))).toBe(false);
  });

  it('does not treat an error redirect as an email change', () => {
    expect(
      isEmailChangeLink(
        readEmailLink('?email_changed=1', '#error=access_denied&error_code=otp_expired'),
      ),
    ).toBe(false);
  });
});

describe('stripAuthParams', () => {
  it('removes token, type, code and email-change parameters', () => {
    expect(
      stripAuthParams(
        '?token_hash=abc&type=email_change&code=xyz&email_changed=1&auth_error=otp_expired',
      ),
    ).toBe('');
  });

  it('keeps unrelated parameters', () => {
    expect(stripAuthParams('?token_hash=abc&type=signup&next=%2Fdashboard')).toBe(
      '?next=%2Fdashboard',
    );
  });

  it('removes the confirmed marker used after sign-up', () => {
    expect(stripAuthParams('?confirmed=1')).toBe('');
  });

  it('returns an empty string when there is nothing to strip', () => {
    expect(stripAuthParams('')).toBe('');
  });
});
