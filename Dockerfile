# The game and its server in one small image: see docs/hosting.md.
FROM node:22-slim AS build
WORKDIR /src
RUN npm install --global pnpm@10.30.1
COPY . .
# error reports and statistics, all optional: see docs/telemetry.md
# the model viewer is for those who work on the game: --build-arg VITE_MODEL_VIEWER=on brings it back
ARG VITE_MODEL_VIEWER=off
ARG VITE_SENTRY_DSN VITE_POSTHOG_KEY VITE_POSTHOG_HOST VITE_ENVIRONMENT GIT_COMMIT RAILWAY_GIT_COMMIT_SHA
RUN pnpm install --frozen-lockfile && GIT_COMMIT="${GIT_COMMIT:-$RAILWAY_GIT_COMMIT_SHA}" pnpm build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /src/apps/server/package.json apps/server/
COPY --from=build /src/apps/server/dist apps/server/dist
COPY --from=build /src/apps/web/dist apps/web/dist
# strangers share this server, so open battles are not shown to everyone
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 LIST_ROOMS=no
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- "http://127.0.0.1:$PORT/healthz" || exit 1
# node itself, not pnpm, so that the signal to stop reaches the server
CMD ["node", "apps/server/dist/main.js"]
