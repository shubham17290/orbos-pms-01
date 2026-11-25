import { describe, expect, it } from 'vitest';
import {
  describeApiError,
  isProjectRef,
  isRedirectAllowed,
  normalizeUrl,
  resolveSiteConfig,
  resolveSmtpConfig,
  templateHasLink,
} from '../lib/auth-email-config.mjs';

describe('normalizeUrl', () => {
  it('trims whitespace and trailing slashes', () => {
    expect(normalizeUrl('  https://app.example///  ')).toBe('https://app.example');
  });

  it('leaves a bare origin alone', () => {
    expect(normalizeUrl('https://app.example')).toBe('https://app.example');
  });
});

describe('isProjectRef', () => {
  it('accepts a 20-character ref', () => {
    expect(isProjectRef('abcdefghijklmnopqrst')).toBe(true);
  });

  it('rejects a project URL or a short value', () => {
    expect(isProjectRef('https://abcdefghijklmnopqrst.supabase.co')).toBe(false);
    expect(isProjectRef('abc')).toBe(false);
  });
});

describe('resolveSmtpConfig', () => {
  it('uses Resend defaults when only RESEND_API_KEY is set', () => {
    const smtp = resolveSmtpConfig({
      RESEND_API_KEY: 're_test_key',
      SMTP_ADMIN_EMAIL: 'no-reply@example.com',
      SMTP_SENDER_NAME: 'Orb OS',
    });
    expect(smtp.errors).toEqual([]);
    expect(smtp).toMatchObject({
      host: 'smtp.resend.com',
      port: 465,
      user: 'resend',
      pass: 're_test_key',
    });
  });

  it('uses explicit SMTP values when provided', () => {
    const smtp = resolveSmtpConfig({
      SMTP_HOST: 'smtp.postmarkapp.com',
      SMTP_PORT: '587',
      SMTP_USER: 'user',
      SMTP_PASS: 'secret',
      SMTP_ADMIN_EMAIL: 'no-reply@example.com',
      SMTP_SENDER_NAME: 'Orb OS',
    });
    expect(smtp.errors).toEqual([]);
    expect(smtp).toMatchObject({ host: 'smtp.postmarkapp.com', port: 587, user: 'user' });
  });

  it('does not invent credentials when nothing is set', () => {
    const smtp = resolveSmtpConfig({});
    expect(smtp.errors.length).toBeGreaterThan(0);
    expect(smtp.host).toBe('');
    expect(smtp.pass).toBe('');
  });

  it('rejects an invalid port and From address', () => {
    const smtp = resolveSmtpConfig({
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '70000',
      SMTP_USER: 'user',
      SMTP_PASS: 'secret',
      SMTP_ADMIN_EMAIL: 'not-an-email',
      SMTP_SENDER_NAME: 'Orb OS',
    });
    expect(smtp.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('SMTP_PORT'),
        expect.stringContaining('SMTP_ADMIN_EMAIL'),
      ]),
    );
  });
});

describe('resolveSiteConfig', () => {
  it('normalizes the Site URL and redirects', () => {
    const site = resolveSiteConfig({
      SITE_URL: 'https://app.example/',
      AUTH_REDIRECT_URLS: 'https://app.example/login/, https://app.example/reset-password',
    });
    expect(site.errors).toEqual([]);
    expect(site.siteUrl).toBe('https://app.example');
    expect(site.redirects).toEqual([
      'https://app.example/login',
      'https://app.example/reset-password',
    ]);
  });

  it('rejects relative redirects', () => {
    const site = resolveSiteConfig({
      SITE_URL: 'https://app.example',
      AUTH_REDIRECT_URLS: '/login',
    });
    expect(site.errors.some((error) => error.includes('not an absolute URL'))).toBe(true);
  });
});

describe('isRedirectAllowed', () => {
  const siteUrl = 'https://app.example';

  it('allows same-origin redirects, including query strings', () => {
    expect(isRedirectAllowed('https://app.example/settings?email_changed=1', [], siteUrl)).toBe(true);
  });

  it('allows an exact allowlist entry on another origin', () => {
    expect(
      isRedirectAllowed('https://auth.example/callback', ['https://auth.example/callback'], siteUrl),
    ).toBe(true);
  });

  it('supports ** wildcards without matching lookalike hosts', () => {
    expect(isRedirectAllowed('https://auth.example/a/b', ['https://auth.example/**'], siteUrl)).toBe(
      true,
    );
    expect(
      isRedirectAllowed('https://auth.example.evil/callback', ['https://auth.example/**'], siteUrl),
    ).toBe(false);
  });

  it('rejects an unlisted origin', () => {
    expect(isRedirectAllowed('https://evil.example/callback', [], siteUrl)).toBe(false);
  });
});

describe('templateHasLink', () => {
  it('accepts the default template (empty content)', () => {
    expect(templateHasLink('')).toBe(true);
    expect(templateHasLink(null)).toBe(true);
  });

  it('accepts ConfirmationURL and TokenHash placeholders', () => {
    expect(templateHasLink('<a href="{{ .ConfirmationURL }}">Confirm</a>')).toBe(true);
    expect(templateHasLink('<a href="{{.TokenHash}}">Confirm</a>')).toBe(true);
  });

  it('rejects a custom template without a link placeholder', () => {
    expect(templateHasLink('<p>Confirm your email</p>')).toBe(false);
  });
});

describe('describeApiError', () => {
  it('uses the API message and trims it', () => {
    expect(describeApiError(401, JSON.stringify({ message: 'Unauthorized\n token' }))).toBe(
      'Supabase returned HTTP 401: Unauthorized token',
    );
  });

  it('falls back to the response text', () => {
    expect(describeApiError(500, 'boom')).toBe('Supabase returned HTTP 500: boom');
  });
});
