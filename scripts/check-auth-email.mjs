#!/usr/bin/env node
/**
 * Read-only check of a Supabase project's Auth email configuration.
 * Tells you whether the project still uses the built-in test mailer, which
 * only delivers to project-team addresses (2 emails/hour), whether the
 * sender/templates are production-ready, and whether the app's redirect URLs
 * are allowlisted.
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

import {
  describeApiError,
  isEmailAddress,
  isProjectRef,
  isRedirectAllowed,
  normalizeUrl,
  splitList,
  templateHasLink,
} from './lib/auth-email-config.mjs';

const token = String(process.env.SUPABASE_ACCESS_TOKEN ?? '').trim();
const ref = String(process.env.SUPABASE_PROJECT_REF ?? '').trim();

const errors = [];
if (!token) errors.push('SUPABASE_ACCESS_TOKEN is required.');
if (!ref) {
  errors.push('SUPABASE_PROJECT_REF is required.');
} else if (!isProjectRef(ref)) {
  errors.push('SUPABASE_PROJECT_REF must be the 20-character project ref, not the project URL.');
}
if (errors.length > 0) {
  for (const error of errors) console.error(`- ${error}`);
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
  console.error(describeApiError(response.status, await response.text()));
  process.exit(1);
}

const config = await response.json();
const configuredRedirects = splitList(config.uri_allow_list).map(normalizeUrl);
const expectedRedirects = splitList(process.env.AUTH_REDIRECT_URLS).map(normalizeUrl);
const siteUrl = normalizeUrl(config.site_url);
const problems = [];

const smtpConfigured = Boolean(config.smtp_host);
if (!smtpConfigured) {
  problems.push(
    'No custom SMTP: the built-in mailer only sends to project-team addresses and allows 2 emails/hour.',
  );
}
if (config.external_email_enabled === false) {
  problems.push('Email sign-in/sign-up is disabled (external_email_enabled = false).');
}
if (config.mailer_autoconfirm === true) {
  problems.push('Email confirmation is disabled (mailer_autoconfirm = true); anyone can sign in unverified.');
}
if (config.mailer_secure_email_change_enabled === false) {
  problems.push(
    'Secure email change is disabled; Settings tells users both addresses must confirm, but only the new address does.',
  );
}
if (smtpConfigured && !isEmailAddress(config.smtp_admin_email)) {
  problems.push('SMTP From address is missing or invalid (smtp_admin_email).');
}
if (smtpConfigured && !String(config.smtp_sender_name ?? '').trim()) {
  problems.push('SMTP sender name is empty (smtp_sender_name).');
}
if (process.env.SITE_URL && siteUrl !== normalizeUrl(process.env.SITE_URL)) {
  problems.push(`Site URL is "${config.site_url}", expected "${normalizeUrl(process.env.SITE_URL)}".`);
}
for (const redirect of expectedRedirects) {
  if (!isRedirectAllowed(redirect, configuredRedirects, siteUrl)) {
    problems.push(`Redirect URL is not allowlisted: ${redirect}`);
  }
}

const templates = [
  ['confirmation', config.mailer_templates_confirmation_content],
  ['recovery', config.mailer_templates_recovery_content],
  ['email change', config.mailer_templates_email_change_content],
];
for (const [name, content] of templates) {
  if (!templateHasLink(content)) {
    problems.push(
      `The ${name} email template has no {{ .ConfirmationURL }} or {{ .TokenHash }} link.`,
    );
  }
}

const rateLimit = Number(config.rate_limit_email_sent);
if (Number.isFinite(rateLimit) && rateLimit > 0 && rateLimit < 10) {
  problems.push(
    `Email rate limit is only ${rateLimit}/hour (rate_limit_email_sent); real users will hit it.`,
  );
}

console.log('Supabase Auth email configuration');
console.log(`  Project:              ${ref}`);
console.log(`  Email enabled:        ${config.external_email_enabled !== false ? 'yes' : 'no'}`);
console.log(`  Confirm email:        ${config.mailer_autoconfirm === false ? 'required' : 'NOT required'}`);
console.log(`  Secure email change:  ${config.mailer_secure_email_change_enabled === false ? 'disabled' : 'both addresses'}`);
console.log(`  Site URL:             ${config.site_url ?? '(not set)'}`);
console.log(`  Redirect allowlist:   ${configuredRedirects.length ? configuredRedirects.join(', ') : '(empty)'}`);
console.log(
  `  Custom SMTP:          ${smtpConfigured ? `${config.smtp_host}:${config.smtp_port ?? '(default port)'}` : 'NOT CONFIGURED (built-in test mailer)'}`,
);
console.log(
  `  Sender:               ${config.smtp_sender_name ? `${config.smtp_sender_name} ` : ''}<${config.smtp_admin_email ?? 'not set'}>`,
);
console.log(`  Email rate limit:     ${config.rate_limit_email_sent ?? '(provider default)'} per hour`);
console.log(`  Email OTP expiry:     ${config.mailer_otp_exp ?? '(default)'} seconds`);
console.log(
  `  Templates:            ${templates.map(([name, content]) => `${name} ${templateHasLink(content) ? 'ok' : 'MISSING LINK'}`).join(', ')}`,
);

if (problems.length > 0) {
  console.log('');
  console.log('Issues found:');
  for (const problem of problems) console.log(`  - ${problem}`);
  console.log('');
  console.log('Fix SMTP, sender and redirects with: npm run configure:auth-email');
  process.exitCode = 2;
} else {
  console.log('');
  console.log('Configuration looks ready for real email delivery.');
}
