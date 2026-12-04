# Security review — Orb OS (Phase 12)

Reviewed: 2026-12-04, post-Phases 03/04/05/10 remainders (PRs #17–#27).

## 1. Authentication & authorization

- Supabase Auth; every data query runs as the authenticated user's JWT.
- **RLS owner policies on all 14 tables** (`own_select/insert/update/delete_*`),
  `anon` revoked everywhere. Verified live by `verify_setup.sql` (15 checks,
  all PASS) and by service-level cross-user tests (foreign conversation /
  action / row → `NotFoundError`, no data change).
- No service_role key anywhere in the client or repo.
- The assistant route trusts no user id from the request body — the session
  token is verified server-side via `auth.getUser()`.

## 2. Secrets

- Repo ships zero secrets (`.env.example` placeholders only; grep-verified).
- `AI_API_KEY` is read **only** in `backend/lib/ai/llm-client.ts`, imported
  exclusively by the server route — never reaches the client bundle
  (`NEXT_PUBLIC_*` is the only prefix the browser sees).
- ⚠️ **Action required:** the Gemini API key shared in chat is treated as
  exposed — rotate it in AI Studio and update the Vercel env var.

## 3. Input validation

- Every service entry point parses input with zod schemas
  (`backend/lib/validation.ts`); AI-proposed write arguments are validated
  against the **same schemas** before persistence (double-guard:
  orchestrator + service).
- Notes search terms are sanitized against PostgREST `or=` syntax injection.

## 4. AI action safety (spec §13)

- The model can only *propose*; nothing executes without an explicit
  per-action approval; decisions are final (no re-decide); every execution
  records the actual outcome (`executed` + result / `failed` + error).
- All proposed tools are allow-listed in the DB CHECK
  (`ai_actions_tool_name_check`) AND in `WRITE_TOOLS`.

## 5. Data integrity

- FKs to `auth.users` with CASCADE on all 14 tables; CHECK constraints on
  enums/lengths; `calendar_events` time-order CHECK; habit frequency CHECK
  (daily/weekly/custom with `target_days` weekday subset).

## 6. Transport & headers

- HTTPS everywhere (Vercel + Supabase). Recommended follow-ups (not yet
  implemented, documented in DEPLOYMENT.md): rate-limit
  `/api/assistant/chat` (e.g. Vercel WAF or Upstash), add a CSP header, and
  enable Supabase MFA for the owner account.

## 7. Known acceptable risks (documented decisions)

- Schedule overlaps are allowed by design (warned in UI, never blocked).
- Activity logs are owner-visible only; no admin surface exists.
- The chat route returns provider error messages verbatim (actionable);
  they contain no secrets.
