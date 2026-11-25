# Orb OS — Docker Deployment Guide

Production-oriented Docker support for the Orb OS single-container Next.js
application. This directory contains documentation and an environment
template only — no application code.

---

## 1. Docker architecture

A three-stage Dockerfile at the repository root:

| Stage | Base | Purpose |
|---|---|---|
| `deps` | `node:20-alpine` | `npm ci` from the root `package-lock.json` (reproducible install) |
| `builder` | inherits `deps` | Copies `frontend/` + `backend/`, exposes `NEXT_PUBLIC_*` build args, runs `npm run build` (= `cd frontend && next build`) |
| `runner` | `node:20-alpine` | Minimal runtime: `node_modules`, `frontend/.next`, `frontend/next.config.js`, `backend/`, `package.json` — runs as a non-root user |

Key facts about this repository that shape the design:

- The **repository root is the build context** — root `package.json` holds all
  scripts and dependencies; `frontend/` has no `package.json` of its own.
- `frontend/next.config.js` enables `experimental.externalDir`, so the
  frontend imports the `backend/` data layer at compile time. **`backend/` must
  always be present in the build context** — never add it to `.dockerignore`.
- Standalone output (`output: 'standalone'`) is **not** enabled; the runner
  uses `next start` (see section 13).
- There is no separate backend server and no `public/` directory.

## 2. Prerequisites

- Docker 20+ (tested with Docker 29.x), running Linux containers
- Network access during build:
  - npm registry (for `npm ci`)
  - `fonts.googleapis.com` / `fonts.gstatic.com` (Next.js downloads the Inter
    font at build time via `next/font/google`)
- The Supabase project URL and anon key (names in section 6; values are
  optional for a smoke-test build because the Supabase client is not yet
  invoked at runtime)

## 3. Building the image

Run from the **repository root** (the directory containing `Dockerfile`).

PowerShell:

```powershell
docker build `
  --build-arg NEXT_PUBLIC_SUPABASE_URL="" `
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="" `
  --build-arg NEXT_PUBLIC_SITE_URL="" `
  -t orb-os:latest .
```

With real values (do not commit them; prefer a local, untracked env file):

```powershell
docker build `
  --build-arg NEXT_PUBLIC_SUPABASE_URL=$env:SUPABASE_URL `
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=$env:SUPABASE_ANON_KEY `
  --build-arg NEXT_PUBLIC_SITE_URL=$env:SITE_URL `
  -t orb-os:latest .
```

Bash:

```bash
docker build \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="" \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="" \
  --build-arg NEXT_PUBLIC_SITE_URL="" \
  -t orb-os:latest .
```

## 4. Running the container

PowerShell:

```powershell
docker run -d --name orb-os -p 3000:3000 orb-os:latest
```

Bash:

```bash
docker run -d --name orb-os -p 3000:3000 orb-os:latest
```

The image is configured with `NODE_ENV=production`, `PORT=3000`,
`HOSTNAME=0.0.0.0`, and an exec-form `CMD ["npm", "run", "start"]` which
executes the repository's own start script (`cd frontend && next start`).

## 5. Port mapping

- Container listens on **3000** (`EXPOSE 3000`, `PORT=3000`).
- `-p 3000:3000` maps host port 3000 → container port 3000.
- Change the host side only, e.g. `-p 8080:3000`, if port 3000 is taken.

## 6. Required build-time environment variables

| Variable | Phase | Where it is used |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | **build time** (`docker build --build-arg`) | inlined into the JS bundle by `next build` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **build time** (`docker build --build-arg`) | inlined into the JS bundle by `next build` |
| `NEXT_PUBLIC_SITE_URL` | **build time** (`docker build --build-arg`) | canonical origin for auth email links (`backend/services/auth.service.ts`); set it in production so links never depend on the browser's current origin |

A template with empty values lives at [`docker/.env.example`](./.env.example)
— never commit real values. SMTP credentials are configured in Supabase, not
in the image; see `scripts/configure-auth-email.mjs`.

## 7. Why `NEXT_PUBLIC_*` variables must be supplied at build time

Next.js statically replaces every `process.env.NEXT_PUBLIC_*` reference with
its literal value **during `next build`** (this is the documented
`NEXT_PUBLIC_` behavior). Consequences:

- Values provided only at `docker run -e ...` arrive too late — the bundle
  already contains whatever was present (or nothing) at build time.
- Therefore the Dockerfile declares them as `ARG` in the builder stage and
  re-exports them via `ENV` so compilation sees them.
- Rebuild the image (`docker build --build-arg ...`) whenever these values
  change.

## 8. Supabase integration considerations

- Supabase is **hosted**; no database container is required. Schema changes
  are applied from the `backend/` directory with the Supabase CLI
  (`supabase db push`), independent of Docker.
- The Supabase client (`backend/lib/supabase.ts`) is currently not invoked by
  any runtime code path — the live data layer is a `localStorage`-backed store.
  The build therefore succeeds with empty build args, but the two variables
  must still be supplied for future Supabase wiring to work.
- The anon key is a **client-side, publishable** key by design (it ships in
  the browser bundle). Never place service-role or other private keys in
  `NEXT_PUBLIC_*` variables, in this image, or in `docker/.env.example`.
- Database RLS policies are intentionally permissive (`anon` full CRUD) —
  an application-security decision tracked outside Docker.

## 9. Inspecting container logs

```powershell
docker logs orb-os            # one shot
docker logs -f orb-os         # follow (Ctrl+C stops following, not the container)
```

Healthy startup looks like:

```
next start` output: "ready - started server on 0.0.0.0:3000"
```

## 10. Stop and remove the container

```powershell
docker stop orb-os
docker rm orb-os
```

Remove the image as well, if desired:

```powershell
docker rmi orb-os:latest
```

## 11. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `npm ci` fails with a lockfile error | `package.json` changed without regenerating `package-lock.json` | Run `npm install` locally, commit the updated lockfile, rebuild. Do not substitute `npm install` inside the Dockerfile. |
| Build fails fetching Google Fonts | No outbound network to `fonts.googleapis.com` from the build | Allow network access for the build, or (app change) self-host the font |
| `Cannot find module ... backend/...` or `@backend/*` resolve errors | `backend/` missing from build context | Ensure `.dockerignore` never excludes `backend/` |
| Container starts then exits | Check `docker logs orb-os` for the exact error | Fix per log output; confirm `frontend/.next` was produced by a successful build |
| HTTP connection refused on localhost:3000 | Container not running, or wrong port mapping | `docker ps`, re-run with `-p 3000:3000` |
| Changes to env vars have no effect | `NEXT_PUBLIC_*` are baked at build time | Rebuild with `--build-arg` (section 7) |
| Build works locally but fails in CI | CI lacks font/npm network access or has no Docker BuildKit | Verify network egress; Docker 23+ includes BuildKit by default |

## 12. Why Docker Compose is not currently included

The deployment is a **single container** talking to a **hosted** Supabase
project — there is no second service for Compose to orchestrate. Adding
`docker-compose.yml` now would only duplicate `docker run` flags. Compose
becomes worthwhile when one of these appears:

- a local Supabase stack (`supabase start`) for development,
- additional services (proxy, monitoring, seed jobs),
- multi-environment orchestration with shared env files.

## 13. Future standalone optimization

The runner currently copies the full `node_modules` (all dependencies live
in `dependencies` — there are no `devDependencies`), so the image is large
(~1 GB). Next.js 13.5.1 supports `output: 'standalone'`, which would shrink
it to roughly 150–250 MB:

1. Add `output: 'standalone'` to `frontend/next.config.js` (an application
   configuration change requiring separate approval — not part of this
   Docker setup).
2. Copy `frontend/.next/standalone` plus `frontend/.next/static` into the
   runner and switch to `CMD ["node", "server.js"]`.

Until then, the current `next start` approach keeps all application files
untouched, as required.

---

*No credentials are stored in this repository or this image. Pass secret
values at build/run time only, via your local environment or a secret manager.*
