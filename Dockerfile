# ---- Stage 1: dependencies -------------------------------------------------
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# The postinstall hook runs `prisma generate`, which loads the config and
# schema, so both must be present before npm ci.
COPY prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/schema.prisma
# Prisma needs a DATABASE_URL string at config load; generate never connects.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
RUN npm ci

# ---- Stage 2: build (includes Prisma generate) -----------------------------
FROM node:22-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Prisma needs a DATABASE_URL string at config load; generate never connects.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
# Generates the typed client into node_modules (@prisma/client). Also runs
# via the postinstall hook above; kept explicit for clarity.
RUN npx prisma generate
# Builds the Next.js app (.next).
RUN npm run build

# ---- Stage 3: runtime ------------------------------------------------------
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
# node_modules carries the Prisma CLI + generated client + engines.
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
# Prisma schema + migrations + seed files (the entrypoint runs
# `prisma migrate deploy` + seed). `lib/` is needed because the seed
# runs from source (tsx) and imports from it.
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY docker-entrypoint.sh .
RUN chmod +x docker-entrypoint.sh
EXPOSE 3000
CMD ["sh", "docker-entrypoint.sh"]
