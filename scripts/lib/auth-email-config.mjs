/**
 * Pure helpers shared by the Supabase Auth email setup scripts.
 *
 * Kept free of network and process access so the validation rules can be
 * unit tested without credentials.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOSTNAME_RE =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const PROJECT_REF_RE = /^[a-z0-9]{20}$/i;

export const RESEND_SMTP_HOST = 'smtp.resend.com';
export const RESEND_SMTP_PORT = 465;
export const RESEND_SMTP_USER = 'resend';

export function normalizeUrl(value) {
  return String(value ?? '').trim().replace(/\/+$/, '');
}

export function splitList(value) {
  return String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function isEmailAddress(value) {
  return EMAIL_RE.test(String(value ?? '').trim());
}

export function isHostname(value) {
  return HOSTNAME_RE.test(String(value ?? '').trim());
}

export function parsePort(value, fallback = null) {
  if (value === undefined || value === null || String(value).trim() === '') return fallback;
  const port = Number(String(value).trim());
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
}

export function isProjectRef(value) {
  return PROJECT_REF_RE.test(String(value ?? '').trim());
}

/**
 * Resolves SMTP settings, preferring explicit SMTP_* values and falling back
 * to Resend's documented SMTP endpoint when only RESEND_API_KEY is present.
 */
export function resolveSmtpConfig(env = {}) {
  const errors = [];
  const resendKey = String(env.RESEND_API_KEY ?? '').trim();
  const host = String(env.SMTP_HOST ?? '').trim() || (resendKey ? RESEND_SMTP_HOST : '');
  const isResend = host.toLowerCase() === RESEND_SMTP_HOST;
  const port = parsePort(env.SMTP_PORT, isResend ? RESEND_SMTP_PORT : null);
  const user = String(env.SMTP_USER ?? '').trim() || (isResend ? RESEND_SMTP_USER : '');
  const pass = String(env.SMTP_PASS ?? '').trim() || (isResend ? resendKey : '');
  const adminEmail = String(env.SMTP_ADMIN_EMAIL ?? '').trim();
  const senderName = String(env.SMTP_SENDER_NAME ?? '').trim();

  if (!host) {
    errors.push('SMTP_HOST is required (or set RESEND_API_KEY to use Resend).');
  } else if (!isHostname(host)) {
    errors.push('SMTP_HOST must be a hostname such as smtp.resend.com.');
  }
  if (port === null) {
    errors.push('SMTP_PORT must be a whole number between 1 and 65535.');
  }
  if (!user) {
    errors.push('SMTP_USER is required (Resend uses the literal "resend").');
  }
  if (!pass) {
    errors.push('SMTP_PASS is required (or set RESEND_API_KEY for Resend).');
  }
  if (!isEmailAddress(adminEmail)) {
    errors.push('SMTP_ADMIN_EMAIL must be a valid From address.');
  }
  if (!senderName) {
    errors.push('SMTP_SENDER_NAME must not be empty.');
  }

  return { errors, host, port, user, pass, adminEmail, senderName };
}

/** Resolves and validates the app URL and redirect allowlist. */
export function resolveSiteConfig(env = {}) {
  const errors = [];
  const siteUrl = normalizeUrl(env.SITE_URL);
  if (!isHttpUrl(siteUrl)) {
    errors.push('SITE_URL must be an absolute http:// or https:// URL.');
  }

  const redirects = splitList(env.AUTH_REDIRECT_URLS).map(normalizeUrl);
  if (redirects.length === 0) {
    errors.push('AUTH_REDIRECT_URLS must contain at least one URL.');
  }
  for (const redirect of redirects) {
    if (!isHttpUrl(redirect)) {
      errors.push(`AUTH_REDIRECT_URLS contains a value that is not an absolute URL: ${redirect}`);
    }
  }

  return { errors, siteUrl, redirects };
}

/**
 * Mirrors the part of GoTrue's redirect check that matters here: a URL on the
 * Site URL's own scheme/host/port is always allowed, otherwise it must match
 * an allowlist entry (with `*`/`**` wildcards).
 */
export function isRedirectAllowed(redirect, allowlist, siteUrl) {
  const target = String(redirect ?? '').trim();
  if (!isHttpUrl(target)) return false;

  try {
    const targetUrl = new URL(target);
    const site = new URL(siteUrl);
    if (
      targetUrl.protocol === site.protocol &&
      targetUrl.hostname === site.hostname &&
      targetUrl.port === site.port
    ) {
      return true;
    }
  } catch {
    /* fall through to the allowlist */
  }

  const matchAgainst = target.split('#')[0];
  return allowlist.some((pattern) => globToRegExp(pattern).test(matchAgainst));
}

function globToRegExp(pattern) {
  const source = String(pattern ?? '')
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');
  return new RegExp(`^${source}$`);
}

/** Turns an API error body into a short, printable message (never a secret). */
export function describeApiError(status, text) {
  let detail = '';
  try {
    const body = JSON.parse(text);
    detail = body.message ?? body.error ?? body.msg ?? '';
  } catch {
    detail = text;
  }
  detail = String(detail).replace(/\s+/g, ' ').trim().slice(0, 300);
  return `Supabase returned HTTP ${status}${detail ? `: ${detail}` : '.'}`;
}

/** True when a custom template still contains a usable confirmation link. */
export function templateHasLink(content) {
  if (typeof content !== 'string' || content.trim() === '') return true;
  return /\{\{\s*\.(?:ConfirmationURL|TokenHash)\s*\}\}/.test(content);
}
