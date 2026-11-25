#!/usr/bin/env node
/**
 * Point Supabase Auth at a real SMTP server and register the app's redirect
 * URLs. Supabase's built-in mailer only sends to project-team addresses and
 * allows 2 messages per hour, so production email auth needs custom SMTP.
 *
 * Required environment variables:
 *   SUPABASE_ACCESS_TOKEN  personal access token (Dashboard -> Account -> Access Tokens)
 *   SUPABASE_PROJECT_REF   project ref (the subdomain in <ref>.supabase.co)
 *   SMTP_HOST              e.g. smtp.resend.com
 *   SMTP_PORT              e.g. 465 or 587
 *   SMTP_USER              SMTP username (Resend uses the literal "resend")
 *   SMTP_PASS              SMTP password / API key
 *   SMTP_ADMIN_EMAIL       From address, e.g. no-reply@auth.example.com
 *   SMTP_SENDER_NAME       display name, e.g. Orb OS
 *   SITE_URL               canonical app URL, e.g. https://orb.example
 *   AUTH_REDIRECT_URLS     comma-separated allowlist, e.g.
 *                          https://orb.example/login,https://orb.example/reset-password,https://orb.example/settings
 *
 * Optional:
 *   DRY_RUN=1              print the request body (password masked) and exit
 *
 * Usage:
 *   npm run configure:auth-email
 *
 * Secrets are read from the environment only and never printed.
 */

const REQUIRED = [
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_PROJECT_REF',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'SMTP_ADMIN_EMAIL',
  'SMTP_SENDER_NAME',
  'SITE_URL',
  'AUTH_REDIRECT_URLS',
];

const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  console.error('See the header of scripts/configure-auth-email.mjs for what each one is.');
  process.exit(1);
}

const env = (name) => process.env[name].trim();
const siteUrl = env('SITE_URL').replace(/\/+$/, '');
const redirects = env('AUTH_REDIRECT_URLS')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const port = Number(env('SMTP_PORT'));

if (!/^https?:\/\//.test(siteUrl)) {
  console.error('SITE_URL must start with http:// or https://');
  process.exit(1);
}
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  console.error('SMTP_PORT must be a valid port number');
  process.exit(1);
}
if (redirects.length === 0) {
  console.error('AUTH_REDIRECT_URLS must contain at least one URL');
  process.exit(1);
}

const body = {
  site_url: siteUrl,
  uri_allow_list: redirects.join(','),
  smtp_host: env('SMTP_HOST'),
  smtp_port: String(port),
  smtp_user: env('SMTP_USER'),
  smtp_pass: env('SMTP_PASS'),
  smtp_admin_email: env('SMTP_ADMIN_EMAIL'),
  smtp_sender_name: env('SMTP_SENDER_NAME'),
};

if (process.env.DRY_RUN === '1') {
  console.log('DRY RUN — no request sent. Body:');
  console.log(JSON.stringify({ ...body, smtp_pass: '***' }, null, 2));
  process.exit(0);
}

const url = `https://api.supabase.com/v1/projects/${encodeURIComponent(env('SUPABASE_PROJECT_REF'))}/config/auth`;

let response;
try {
  response = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
} catch (error) {
  console.error(`Could not reach the Supabase Management API: ${error.message}`);
  process.exit(1);
}

const text = await response.text();
if (!response.ok) {
  console.error(`Supabase rejected the update (HTTP ${response.status}):`);
  console.error(text);
  process.exit(1);
}

console.log('Supabase Auth email configuration updated.');
console.log(`  Site URL:      ${siteUrl}`);
console.log(`  Redirect URLs: ${redirects.join(', ')}`);
console.log(`  SMTP server:   ${body.smtp_host}:${body.smtp_port}`);
console.log(`  SMTP user:     ${body.smtp_user}`);
console.log(`  From:          ${body.smtp_sender_name} <${body.smtp_admin_email}>`);
console.log('');
console.log('Next: send a test sign-up and password-reset email to an address outside your Supabase team.');
