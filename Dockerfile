# ORB OS — production Docker build (multi-stage)
# Stage 1 (deps)    — reproducible dependency install from the root lockfile
# Stage 2 (builder) — Next.js compilation; experimental.externalDir requires both
#                     frontend/ and backend/ in the build context
# Stage 3 (runner)  — minimal production runtime, non-root user
# Line endings: LF (required for alpine /bin/sh)

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS builder
# NEXT_PUBLIC_* values are inlined into the bundle by `next build`,
# so they must be present at build time (docker build --build-arg ...).
ARG NEXT_PUBLIC_SUPABASE_URL=
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=
ARG NEXT_PUBLIC_SITE_URL=
ENV NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=${NEXT_PUBLIC_SUPABASE_ANON_KEY} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
# frontend/ and backend/ must both be copied: the frontend imports the
# backend data layer via the @backend/* alias (see frontend/next.config.js).
COPY frontend ./frontend
COPY backend ./backend
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    npm_config_cache=/tmp/.npm
# Only what `npm run start` (= cd frontend && next start) needs at runtime.
COPY package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/frontend/.next ./frontend/.next
COPY --from=builder /app/frontend/next.config.js ./frontend/next.config.js
COPY --from=builder /app/backend ./backend
# Dedicated non-root user; own .next so the runtime cache directory is writable.
RUN addgroup -S appgroup \
    && adduser -S -G appgroup -h /home/appuser appuser \
    && mkdir -p /home/appuser /app/frontend/.next/cache \
    && chown -R appuser:appgroup /home/appuser /app/frontend/.next
USER appuser
EXPOSE 3000
CMD ["npm", "run", "start"]
