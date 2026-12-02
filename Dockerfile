FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.6.5 --activate

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/schema/package.json packages/schema/
COPY packages/game-engine/package.json packages/game-engine/
COPY apps/server/package.json apps/server/

RUN pnpm install --filter @cbg/server... --frozen-lockfile || pnpm install --filter @cbg/server...

COPY packages/schema packages/schema
COPY packages/game-engine packages/game-engine
COPY apps/server apps/server

RUN pnpm --filter @cbg/schema build \
 && pnpm --filter @cbg/game-engine build \
 && pnpm --filter @cbg/server build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app ./

EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
