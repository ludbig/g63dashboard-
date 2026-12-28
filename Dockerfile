FROM node:22-bookworm AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/skins/package.json packages/skins/package.json
COPY packages/transit/package.json packages/transit/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production
ENV MOCK_DATA=true
ENV PORT=8787
ENV HOST=0.0.0.0
ENV CONFIG_PATH=/app/config.json
ENV DB_PATH=/app/data/dashboard.db
COPY --from=build /app /app
EXPOSE 8787
CMD ["node", "apps/server/dist/index.js"]
