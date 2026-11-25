# Orb OS — Docker Integration Audit Report

**Audit Type:** Read-only audit of existing project structure, configuration, and dependencies.
**Project:** Orb OS (personal management app)
**Framework:** Next.js 13, TypeScript, Tailwind CSS, Supabase
**Date:** 2026-11-14

---

## 1. Project Architecture

### Directory Structure
```
C:\01 Orb OS 01\Orb-OS-01/
├── .git/                    Git repository
├── .gitignore               Git ignore rules
├── package.json             Root package.json (scripts for frontend only)
├── package-lock.json        Dependency lockfile
├── README.md                Project documentation
├── frontend/                Next.js application (UI)
│   ├── app/                 Next.js app router routes
│   ├── components/          Layout, shared, and UI components (shadcn/ui)
│   ├── features/            Feature-specific components (dashboard, goals, tasks)
│   ├── hooks/               React hooks (use-auth, use-planner-data, etc.)
│   ├── config/              Navigation configuration
│   ├── lib/                 Utilities, dates, validations
│   ├── next-config.js       Next.js configuration
│   ├── tailwind-config.ts   Tailwind CSS configuration
│   ├── postcss-config.js    PostCSS configuration
│   └── tsconfig.json        TypeScript configuration
└── backend/                 Data layer and Supabase assets
    ├── lib/supabase.ts      Supabase client initialization
    ├── supabase/migrations/ Database schema migrations (SQL)
    ├── services/            Data service APIs (auth, goals, tasks, habits, routines, activities)
    ├── types/               Domain types (planner.ts)
    └── constants/           Shared domain constants
```

### Key Observations
- **Single Next.js application** — no separate backend server process. The `backend/` directory holds the data layer, Supabase assets, and service functions that the frontend imports via the `@backend/*` path alias (resolves to `../backend/*`).
- **App Router enabled** — using Next.js 13+ `app/` directory with `layout.tsx`, `page.tsx`, and route-specific files.
- **`externalDir: true`** experimental flag in `next.config.js` — the production build outputs to `.next/standalone`, which is favorable for Docker deployment (smaller footprint, native Node.js server).
- **No separate backend** — authentication, data storage, and business logic all reside in Supabase. The services in `backend/services/` query Supabase directly through `getSupabase()`. (Correction, 2026-11-22: an earlier version of this report claimed a `backend/store.ts` localStorage fallback existed; it did at audit time, but the mock store has since been deleted and all services are Supabase-backed.)

---

## 2. Technology and Dependency Versions

| Dependency | Version | Notes |
|---|---|---|
| **Next.js** | 13.5.1 | App router enabled, `externalDir: true` |
| **Node.js** | (via `@types/node` 20.6.2, `typescript` 5.2.2) | Target Node 16+ compatible |
| **React** | 18.2.0 | With `react-dom` 18.2.0 |
| **TypeScript** | 5.2.2 | Strict mode, `esModuleInterop` |
| **Tailwind CSS** | 3.3.3 | With `tailwind-merge` 2.5.2, `tailwindcss-animate` 1.0.7 |
| **Supabase JS** | ^2.58.0 | `@supabase/supabase-js` |
| **Radix UI** | Various | radix-ui/react-* components |
| **Lucide React** | ^0.446.0 | Icon set |
| **React Hook Form** | ^7.53.0 | Form handling |
| **Zod** | ^3.23.8 | Schema validation |
| **Date-fns** | ^3.6.0 | Date utilities |
| **Embla Carousel React** | ^8.3.0 | Carousel |
| **Recharts** | ^2.12.7 | Charts |
| **Sonner** | ^1.5.0 | Toast notifications |

### Package Manager
- `npm` with `package-lock.json` lockfile.

### Build and Start Scripts (from `package.json`)
```json
{
  "scripts": {
    "dev": "cd frontend && next dev",
    "build": "cd frontend && next build",
    "start": "cd frontend && next start",
    "lint": "cd frontend && next lint",
    "typecheck": "tsc --noEmit -p frontend/tsconfig.json",
    "test": "vitest run"
  }
}
```

---

## 3. Supabase Integration

### Initialization
The Supabase client is initialized in `backend/lib/supabase.ts`:

```ts
export function getSupabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new ApiError(
        'configuration_error',
        'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and ' +
          'NEXT_PUBLIC_SUPABASE_ANON_KEY, then restart the app.',
      );
    }
    client = createClient(url, anonKey);
  }
  return client;
}
```

**Required environment variables** (names only — values never printed):
- `NEXT_PUBLIC_SUPABASE_URL` — the Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the anonymous/public API key

### Configuration
- The Supabase client is a browser-side singleton (via `getSupabase()`), created once per page load.
- Row Level Security (RLS) is enabled on all tables.
- Policies allow only the `authenticated` role, scoped per user (`auth.uid() = user_id`); anonymous users can read and write nothing. (Correction, 2026-11-22: the original wide-open `anon` policies were replaced by migration `20261122120000_add_user_scoping.sql`.)
- Migrations create tables: `goals`, `goal_milestones`, `tasks`, `profiles`, `habits`, `habit_entries`, `routines`, `routine_activities`, `activity_logs`, with indexes and CHECK constraints.

### Server-side vs Client-side
- The `getSupabase()` function is called from the backend services, which run in the browser: the frontend's client components import `@backend/services/*` directly, and those services query Supabase with the signed-in user's session.
- There are no server components or edge functions in the data path.

---

## 4. Existing Environment

### Environment Files
- `.env` and `.env*.local` are listed in `.gitignore` (lines 30-31).
- **No `.env` files exist** in the project repository.
- No `.env.local` or `.env.production` files present.

### Git Ignore (`.gitignore`)
Key entries relevant to Docker:
```
/node_modules
/.pnp
.node_modules

/.next/           /*/frontend/.next/
/out/
/build

.env
.env*.local

.vercel

*.tsbuildinfo
next-env.d.ts
```

### Deployment Configuration
- No existing Dockerfiles, `docker-compose.yml`, or deployment configuration files.
- No Vercel-specific configuration beyond `.vercel` in `.gitignore`.
- Netlify plugin installed: `@netlify/plugin-nextjs` ^5.15.1 (for Netlify deployments).

---

## 5. Docker Compatibility Assessment

### General Assessment: **Docker-ready with minor configuration**

The project is compatible with Docker deployment. The Next.js 13 app router with `externalDir: true` produces a standalone output that works well with a minimal Docker setup.

### Recommended Dockerfile Strategy

**Multi-stage build using Node.js:**

```dockerfile
# Stage 1: Build
FROM node:20-alpine AS builder
WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm install

# Copy source code
COPY . .

# Next.js build — produces .next/standalone
RUN npm run build

# Stage 2: Production
FROM node:20-alpine AS runner
WORKDIR /app

# Create non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Copy only the standalone output from builder
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

# Set environment (never commit actual values)
ENV NODE_ENV=production

# Expose the default Next.js port
EXPOSE 3000

# Start the application
CMD ["node", "server.js"]
```

**Why this works:**
- `externalDir: true` in `next.config.js` generates a `.next/standalone/` directory with a `server.js` and all necessary files — the production image only needs this + static assets.
- Using `node:20-alpine` keeps the image size small (~50MB).
- The multi-stage build ensures no source code or development dependencies are in the final image.

### Required Environment Variables (names only)
These must be set at runtime (e.g., via Docker secrets, `docker run -e`, or `docker-compose` environment):

1. `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
2. `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anonymous/public key
3. `NEXT_PUBLIC_SITE_URL` — canonical app URL used in auth email links

**Never store actual values in the Docker image** — pass them at container start time.
`NEXT_PUBLIC_*` values are inlined by `next build`, so they belong in
`docker build --build-arg`, not only `docker run -e`.

> **Do not add a service-role key to the frontend.** Any `NEXT_PUBLIC_`
> variable ships to every browser; publishing `service_role` would bypass RLS
> for anyone who opens DevTools. If a privileged operation is ever needed,
> run it in a server-only environment with a secret key that is never bundled.

### Recommended `.dockerignore`
```
node_modules
.next
.git
.env
.env*.local
Dockerfile
docker-compose.yml
*.md
```

**Rationale:**
- `node_modules` — installed at runtime; including it bloats the image (handled by `npm install` in the build stage).
- `.next` — the build output is copied selectively from the builder stage; keeping the raw `.next` out avoids confusion and ensures only the standalone output is used.
- `.env` / `.env*.local` — never commit secrets; the `.gitignore` already handles this.
- `Dockerfile` / `docker-compose.yml` — these are the deployment files themselves, not content to ignore.
- `*.md` — optional, to keep the image context clean.

### Is Docker Compose Necessary?

**Not strictly necessary** if connecting to a remote Supabase project. The Next.js app only needs the environment variables listed above.

**However, Docker Compose is recommended** if:
- Local development requires a local Supabase instance (`supabase start`).
- The team wants a single `docker-compose up` command to start both the app and Supabase locally.
- The deployment involves multiple services (e.g., a database proxy, monitoring, etc.).

If local Supabase development is desired, a `docker-compose.yml` could reference the Supabase image or use the Supabase CLI Docker setup. Since the project currently connects to a remote Supabase project via env vars, Docker Compose is optional for the initial Docker implementation.

---

## 6. Potential Compatibility Issues

| Issue | Severity | Mitigation |
|---|---|---|
| **Next.js 13.5.1 `externalDir` experimental flag** | Low | The flag is stable in Next.js 13.5; used intentionally in `next.config.js`. |
| **Node.js 20+ requirement** | Medium | Ensure the base image uses `node:20` or `node:21`. Alpine variant is compatible. |
| **@supabase/supabase-js v2.58.0** | Low | Well-supported; the client works in any Node.js environment including Docker. |
| **Tailwind CSS JIT mode** | Low | Configuration is compatible; ensure `content` paths cover all dynamic imports used in the app. |
| **No build optimization for Docker** | Medium | The recommended multi-stage build addresses this; without it, images can be very large. |
| **Missing `output: 'standalone'` in next config** | Low | Already configured via `externalDir: true` — produces the standalone output needed for the runner stage. |
| **Supabase RLS policies are very permissive** | Medium | ~~Policies allow `anon` full CRD on all tables.~~ Resolved 2026-11-22: policies now allow only the `authenticated` role, scoped per user (`auth.uid() = user_id`); `anon` has no grants. |

---

## 7. Files to Create or Modify in Next Phase

### Files to **CREATE**

1. **`Dockerfile`** (at project root `C:\01 Orb OS 01\Orb-OS-01\Dockerfile`)
   - Multi-stage Next.js 13 production Dockerfile as described above.

2. **`.dockerignore`** (at project root `C:\01 Orb OS 01\Orb-OS-01\.dockerignore`)
   - Rules to exclude development artifacts from the build context.

3. **(Optional) `docker-compose.yml`** (at project root)
   - If local Supabase development is desired, add a compose file that starts both the Next.js app and a local Supabase instance.
   - If only remote Supabase is used, this file is optional.

### Files to **MODIFY**

4. **`.gitignore`** — already contains entries for `.env`, `.env*.local`, `.next`, and `/out/`. No changes needed unless adding Docker-specific ignores that aren't already covered.

5. **`next.config.js`** — already has `externalDir: true`; no changes needed.

### Files to **NOT MODIFY** (read-only audit constraint respected)

- No application logic changes.
- No dependency modifications.
- No `.env` file creation or modification.
- No git history changes.

---

## Recommendation

The Orb OS project is **Docker-ready** with the correct configuration. The Next.js 13 app router, combined with `externalDir: true`, produces a standalone output that fits the multi-stage Docker build pattern perfectly.

**Recommended next steps:**

1. **Create the `Dockerfile`** using the multi-stage Node.js pattern shown above.
2. **Create the `.dockerignore`** file to exclude development artifacts.
3. **Decide on Docker Compose**: If the team needs local Supabase for development, add a `docker-compose.yml` that references the Supabase official image or uses `supabase/cli`. If the app connects to a remote Supabase project, Docker Compose is optional for Phase 1.
4. **Document the required environment variables** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) in a `README.Docker` or similar, noting that these must be provided at runtime and must never be baked into the image.
5. **Test the build locally** with `docker build` and `docker run` to verify the Next.js app starts correctly and connects to Supabase.

The architecture is clean — a single Next.js frontend backed by Supabase with no separate backend server. This simplifies Docker deployment to a single-container setup, making the recommended strategy straightforward and production-ready.