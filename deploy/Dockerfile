# Build context: the repository root. compose.yml sets it.
FROM oven/bun:1.4.4 AS deps
WORKDIR /app
ENV HUSKY=0
COPY package.json bun.lock ./
COPY packages/aguacate-server/package.json packages/aguacate-server/
COPY packages/aguacate-shared/package.json packages/aguacate-shared/
COPY packages/aguacate-web/package.json packages/aguacate-web/
RUN bun install --frozen-lockfile

FROM deps AS web-build
COPY tsconfig.base.json ./
COPY packages/aguacate-shared packages/aguacate-shared
COPY packages/aguacate-web packages/aguacate-web
RUN cd packages/aguacate-web && bun run build

FROM oven/bun:1.4.4-alpine AS app
WORKDIR /app
ENV NODE_ENV=production \
	PORT=8787 \
	DATABASE_PATH=/data/cate.db
COPY --from=deps /app ./
COPY package.json tsconfig.base.json ./
COPY packages/aguacate-shared packages/aguacate-shared
COPY packages/aguacate-server packages/aguacate-server
COPY data data
RUN apk add --no-cache su-exec && mkdir -p /data && chown bun:bun /data
WORKDIR /app/packages/aguacate-server
EXPOSE 8787
# A named volume created before the chown above stays root-owned, so fix it at each start.
ENTRYPOINT ["sh", "-c", "d=$(dirname \"$DATABASE_PATH\") && mkdir -p \"$d\" && chown -R bun:bun \"$d\" && exec su-exec bun \"$@\"", "--"]
CMD ["bun", "src/index.ts"]

FROM caddy:2-alpine AS caddy
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/packages/aguacate-web/dist /srv
