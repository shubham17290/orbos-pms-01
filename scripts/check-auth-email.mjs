#!/usr/bin/env node
/**
 * Read-only check of a Supabase project's Auth email configuration.
 * Tells you whether the project still uses the built-in test mailer, which
 * only delivers to project-team addresses (2 emails/hour), and whether the
 * app's redirect URLs are allowlisted.
 *
 * Required environment variables:
 *   SUPABASE_ACCESS_TOKEN  personal access token (Dashboard -> Account -> Access Tokens)
 *   SUPABASE_PROJECT_REF   project ref (the subdomain in <ref>.supabase.co)
 *
 * Optional:
 *   SITE_URL               expected canonical app URL; mismatches are flagged
 *   AUTH_REDIRECT_URLS     comma-separated URLs that must be allowlisted
 *
 * Usage:
 *   npm run check:auth-email
 *
 * Secrets are never printed.
 */

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const ref = process.env.SUPABASE_PROJECT_REF?.trim();

if (!token || !ref) {
  console.error('Missing SUPABASE_ACCESS_TOKEN or SUPABASE_PROJECT_REF.');
  process.exit(1);
}

const url = `https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/config/auth`;

let response;
try {
  response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
} catch (error) {
  console.error(`Could not reach the Supabase Management API: ${error.message}`);
  process.exit(1);
}

if (!response.ok) {
  console.error(`Supabase returned HTTP ${response.status}:`);
  console.error(await response.text());
  process.exit(1);
}

const config = await response.json();
const configuredRedirects = String(config.uri_allow_list ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const expectedRedirects = String(process.env.AUTH_REDIRECT_URLS ?? '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const smtpConfigured = Boolean(config.smtp_host);
const problems = [];

if (!smtpConfigured) {
  problems.push(
    'No custom SMTP: the built-in mailer only sends to project-team addresses and allows 2 emails/hour.',
  );
}
if (config.external_email_enabled === false) {
  problems.push('Email sign-in/sign-up is disabled (external_email_enabled = false).');
}
if (process.env.SITE_URL && config.site_url !== process.env.SITE_URL.replace(/\/+$/, '')) {
  problems.push(`Site URL is "${config.site_url}", expected "${process.env.SITE_URL}".`);
}
for (const redirect of expectedRedirects) {
  if (!configuredRedirects.includes(redirect)) {
    problems.push(`Redirect URL is not allowlisted: ${redirect}`);
  }
}

console.log('Supabase Auth email configuration');
console.log(`  Project:             ${ref}`);
console.log(`  Email enabled:       ${config.external_email_enabled !== false ? 'yes' : 'no'}`);
console.log(`  Confirm email:       ${config.mailer_autoconfirm === false ? 'required' : 'not required'}`);
console.log(`  Site URL:            ${config.site_url ?? '(not set)'}`);
console.log(`  Redirect allowlist:  ${configuredRedirects.length ? configuredRedirects.join(', ') : '(empty)'}`);
console.log(`  Custom SMTP:         ${smtpConfigured ? `${config.smtp_host}:${config.smtp_port}` : 'NOT CONFIGURED (built-in test mailer)'}`);
console.log(`  Email rate limit:    ${config.rate_limit_email_sent ?? '(provider default)'} per hour`);
console.log(`  Email OTP expiry:    ${config.mailer_otp_exp ?? '(default)'} seconds`);

if (problems.length > 0) {
  console.log('');
  console.log('Issues found:');
  for (const problem of problems) console.log(`  - ${problem}`);
  console.log('');
  console.log('Fix SMTP and redirects with: npm run configure:auth-email');
  process.exitCode = 2;
} else {
  console.log('');
  console.log('Configuration looks ready for real email delivery.');
}
