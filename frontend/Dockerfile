FROM node:20-alpine AS builder

WORKDIR /app

ENV DOCKER_BUILD=1

# CI-repair (2026-02): the 2025-era file list copied deleted files
# (next.config.js, tailwind.config.js, postcss.config.js, i18n.ts were
# removed by the ESM/vinext migration). Copy the current build inputs only —
# npm ci requires package.json + package-lock.json first.
COPY package.json package-lock.json* tsconfig.json next.config.mjs tailwind.config.cjs postcss.config.cjs ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN apk add --no-cache curl

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

RUN chown -R nextjs:nodejs /app

USER nextjs
EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME=0.0.0.0

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:3000/ || exit 1

CMD ["node", "server.js"]
