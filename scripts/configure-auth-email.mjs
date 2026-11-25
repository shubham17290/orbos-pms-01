#!/usr/bin/env node
/**
 * Point Supabase Auth at a real SMTP server and register the app's redirect
 * URLs. Supabase's built-in mailer only sends to project-team addresses and
 * allows 2 messages per hour, so production email auth needs custom SMTP.
 *
 * Required environment variables:
 *   SUPABASE_ACCESS_TOKEN  personal access token (Dashboard -> Account -> Access Tokens)
 *   SUPABASE_PROJECT_REF   project ref (the subdomain in <ref>.supabase.co)
 *   SITE_URL               canonical app URL, e.g. https://orb.example
 *   AUTH_REDIRECT_URLS     comma-separated allowlist, e.g.
 *                          https://orb.example/login,https://orb.example/reset-password,https://orb.example/settings
 *   SMTP_ADMIN_EMAIL       From address, e.g. no-reply@auth.example.com
 *   SMTP_SENDER_NAME       display name, e.g. Orb OS
 *
 * SMTP credentials — either set all four SMTP_* values:
 *   SMTP_HOST              e.g. smtp.resend.com
 *   SMTP_PORT              e.g. 465 or 587
 *   SMTP_USER              SMTP username (Resend uses the literal "resend")
 *   SMTP_PASS              SMTP password / API key
 *
 * ...or set RESEND_API_KEY and let the script use Resend's SMTP endpoint
 * (smtp.resend.com:465, user "resend"). The From address must be verified in
 * Resend. No credentials are invented or printed.
 *
 * Optional:
 *   DRY_RUN=1              print the request body (password masked) and exit
 *
 * Usage:
 *   npm run configure:auth-email
 *
 * Secrets are read from the environment only and never printed.
 */

import {
  describeApiError,
  isProjectRef,
  normalizeUrl,
  resolveSiteConfig,
  resolveSmtpConfig,
} from './lib/auth-email-config.mjs';

const token = String(process.env.SUPABASE_ACCESS_TOKEN ?? '').trim();
const ref = String(process.env.SUPABASE_PROJECT_REF ?? '').trim();

const smtp = resolveSmtpConfig(process.env);
const site = resolveSiteConfig(process.env);
const errors = [...smtp.errors, ...site.errors];

if (!token) errors.push('SUPABASE_ACCESS_TOKEN is required.');
if (!ref) {
  errors.push('SUPABASE_PROJECT_REF is required.');
} else if (!isProjectRef(ref)) {
  errors.push('SUPABASE_PROJECT_REF must be the 20-character project ref, not the project URL.');
}

if (errors.length > 0) {
  for (const error of errors) console.error(`- ${error}`);
  console.error('');
  console.error('See the header of scripts/configure-auth-email.mjs for every variable.');
  process.exit(1);
}

const siteUrl = normalizeUrl(site.siteUrl);
const redirects = site.redirects.map(normalizeUrl);

const body = {
  site_url: siteUrl,
  uri_allow_list: redirects.join(','),
  smtp_host: smtp.host,
  /* The Management API documents smtp_port as a string. */
  smtp_port: String(smtp.port),
  smtp_user: smtp.user,
  smtp_pass: smtp.pass,
  smtp_admin_email: smtp.adminEmail,
  smtp_sender_name: smtp.senderName,
  /* Production defaults this app relies on: confirm sign-ups, and require
     both the current and the new address to confirm an email change. */
  mailer_autoconfirm: false,
  mailer_secure_email_change_enabled: true,
  mailer_allow_unverified_email_sign_ins: false,
};

if (process.env.DRY_RUN === '1') {
  console.log('DRY RUN — no request sent. Body:');
  console.log(JSON.stringify({ ...body, smtp_pass: '***' }, null, 2));
  process.exit(0);
}

const apiBase = 'https://api.supabase.com/v1';
const headers = {
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
};

async function api(path, init) {
  let response;
  try {
    response = await fetch(`${apiBase}${path}`, { ...init, headers });
  } catch (error) {
    console.error(`Could not reach the Supabase Management API: ${error.message}`);
    process.exit(1);
  }
  if (!response.ok) {
    console.error(describeApiError(response.status, await response.text()));
    process.exit(1);
  }
  return response;
}

/* Confirm the token can reach this exact project before changing anything.
   Printing the project name lets the operator spot a wrong ref. */
const projectResponse = await api(`/projects/${encodeURIComponent(ref)}`);
const project = await projectResponse.json();
if (project.ref !== ref) {
  console.error(
    `The API returned project "${project.ref ?? '(unknown)'}" for ref "${ref}". Nothing was changed.`,
  );
  process.exit(1);
}
console.log(`Target project: ${project.name} (${project.ref}, ${project.region ?? 'unknown region'})`);

await api(`/projects/${encodeURIComponent(ref)}/config/auth`, {
  method: 'PATCH',
  body: JSON.stringify(body),
});

console.log('Supabase Auth email configuration updated.');
console.log(`  Site URL:           ${siteUrl}`);
console.log(`  Redirect URLs:      ${redirects.join(', ')}`);
console.log(`  SMTP server:        ${smtp.host}:${smtp.port}`);
console.log(`  SMTP user:          ${smtp.user}`);
console.log(`  From:               ${smtp.senderName} <${smtp.adminEmail}>`);
console.log('  Confirm sign-ups:   required');
console.log('  Secure email change: both addresses must confirm');
console.log('');
console.log(
  'Next: send a test sign-up and password-reset email to an address outside your Supabase team,',
);
console.log('then run `npm run check:auth-email` to verify the saved configuration.');
