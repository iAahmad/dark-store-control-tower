
# --------------------------------------------------
# Base
# --------------------------------------------------
FROM node:24-bookworm-slim AS base

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN npm install --global pnpm@12.21.0

# --------------------------------------------------
# All Dependencies (Build + Migration)
# --------------------------------------------------
FROM base AS dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN pnpm install --frozen-lockfile

# --------------------------------------------------
# Production Dependencies (API Runtime)
# --------------------------------------------------
FROM base AS production-dependencies

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

RUN pnpm install --prod --frozen-lockfile

# --------------------------------------------------
# Build
# --------------------------------------------------
FROM dependencies AS build

COPY prisma ./prisma
COPY prisma7.config.ts ./

ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"

RUN pnpm exec prisma generate

COPY src ./src

# --------------------------------------------------
# Runtime
# --------------------------------------------------
FROM base AS runtime

ENV NODE_ENV=production
ENV PORT=5000

WORKDIR /app

COPY package.json ./

COPY --from=production-dependencies /app/node_modules ./node_modules

COPY --from=build /app/src ./src
COPY --from=build /app/generated ./generated

USER node

EXPOSE 5000

CMD ["node", "--experimental-strip-types", "src/server.js"]

# --------------------------------------------------
# Migration
# --------------------------------------------------
FROM build AS migration

CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]
