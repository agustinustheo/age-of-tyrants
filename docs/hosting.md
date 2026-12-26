# Running the server for friends

One small server handles both jobs: it serves the built game and relays messages between players in a room. Rooms exist only on the server where they were opened, so giving everyone one public address makes playing together effortless.

**Cloudflare** is the main way to host the game: it is free, always awake and needs no computer of your own. If you prefer your own machine with no daily limit, the **Node** server runs directly or in Docker.

## The quick way: Cloudflare (free)

Create a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up), then run:

```sh
pnpm install
pnpm cloudflare
```

The first deploy opens your browser to sign in, asks for your subdomain, generates a `ROOM_SECRET` automatically and puts the game at `https://age-of-tyrants.<your name>.workers.dev`. Later deploys keep that secret and publish the new build.

If `pnpm` runs builds on another machine, pull the build back as shown in [AGENTS.md](../AGENTS.md), then run `node apps/cloudflare/deploy.ts` locally.

Help on the title screen points to the original docs site. To host your own copy too, run `pnpm cloudflare:docs` (`https://help-age-of-tyrants.<your name>.workers.dev`) and update `link rel=help` in `apps/web/index.html`.

To use a custom domain on Cloudflare, open the Worker in the dashboard and choose **Settings, Domains & Routes, Add, Custom domain**. To test the Worker locally after `pnpm build`, run:

```sh
cd apps/cloudflare
node node_modules/wrangler/bin/wrangler.js dev --port 8787
```

## Your own machine (Docker or Node)

To run the Node server directly after `pnpm build`:

```sh
PORT=8080 node apps/server/dist/main.js --host
```

Or with Docker:

```sh
docker build -t tyrants .
docker run -d --name tyrants --restart unless-stopped --stop-timeout 10 -p 127.0.0.1:8080:8080 \
  -e PUBLIC_URL=https://tyrants.example.com \
  -e ROOM_SECRET=$(openssl rand -hex 32) \
  -e TRUST_PROXY=1 \
  tyrants
```

Put an HTTPS reverse proxy in front of port 8080 so browsers upgrade to `wss:`. With [Caddy](https://caddyserver.com):

```
tyrants.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

With nginx, pass WebSocket upgrade headers explicitly:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 60s;
}
```

On a local network without a proxy, `-p 8080:8080` and no `TRUST_PROXY` is enough.

### Check that it works

1. `curl https://<address>/healthz` returns `{"ok":true,"rooms":0,"players":0}` (on Cloudflare, `{"ok":true}`).
2. Open the address, choose **Play with friends**, then **Open a new battle**.
3. Open the invitation link on a phone off your wifi. Both seats should appear in the room.

## Hosting the static page separately

You can serve `apps/web/dist` from any static host and point it at a separate friends server:

```sh
VITE_GAME_SERVER=https://tyrants.example.com pnpm build
```

Add that static site's origin to `ALLOWED_ORIGINS` on the server. An `https:` page can only connect to an `https:` server. Hosts that block external sockets (such as claude.ai) show a note with the server's address instead.

## How the servers behave

- **Requirements (Node):** No database and no disk. Run **one instance only**, because rooms live in memory. Allow WebSockets at `/play`. Expect around 60 MB of RAM and minimal CPU; first load is under 1 MB, and a six-player match uses under 10 kB/s per player.
- **Restarts:** On `SIGTERM`, the Node server warns connected pages and stops within 2 seconds; browsers reconnect with their seat pass after a brief pause. On Cloudflare, room state is persisted across restarts, though a new deploy still pauses active rooms for a few seconds.
- **Short drops:** The server checks liveness every 4 seconds and keeps seats during reconnects. An empty room waits 90 seconds on Node; on Cloudflare, a room with no running battle for 3 hours closes to save quota.
- **Logs:** The Node server logs starts, stops, room and player count changes and refusals, with no names, addresses, codes or messages. Cloudflare writes nothing unless `observability` is enabled in `wrangler.jsonc` (which logs addresses and room codes).
- **Watchers:** In a six-player large-map battle (~600 units), a snapshot is 960 kB raw (220 kB compressed) streamed in 14 pieces over 1.5 seconds. Building it takes ~20 ms on a fast host, and watchers joining within 10 seconds share one copy. A watcher enters the live match in 3 to 10 seconds and uses under 10 kB/s afterwards.
- **Admission hook:** `mayOpen` in `packages/rooms/src/open.ts` is the single place where both servers decide who may open a room. Accounts and payments do not exist.

### Cloudflare free plan capacity

Cloudflare counts 20 inbound messages to a room as 1 request, with 100,000 free requests a day (outbound messages and static files do not count). At default battle speed:

| Battle      | Inbound messages per second | Estimated battle-hours per day |
| ----------- | --------------------------: | -----------------------------: |
| Two players |                         9.4 |                       about 59 |
| Six players |                        15.0 |                       about 37 |

Count conservatively on 28 combined room-hours a day for Durable Object duration limits. Six watchers add roughly 0.8 inbound messages/s (7 to 9 percent of a room's traffic) and do not keep a room alive once players leave:

| Battle on a large map | Without watchers | With six watchers                   |
| --------------------- | ---------------- | ----------------------------------- |
| Two players           | 9.7 msg/s        | 9.8 from players, 0.8 from all six  |
| Six players           | 16.4 msg/s       | 16.8 from players, 0.8 from all six |

When daily quota runs out, players see that online play reopens at midnight UTC; solo battles keep working. Paid Cloudflare plans remove the daily limit.

## Settings

Node reads environment variables; Cloudflare reads `vars` in `apps/cloudflare/wrangler.jsonc` (`PUBLIC_URL`, `ALLOWED_ORIGINS`, `LIST_ROOMS`, `MAX_ROOMS`; redeploy after editing, and check `/healthz` for mistakes). Generate `ROOM_SECRET` with `openssl rand -hex 32`.

| Variable          | Meaning                                                                                                                                                     | Default                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `PORT`            | Listening port (most hosts set this)                                                                                                                        | `5173` (`8080` in Docker)                                             |
| `HOST`            | Bind address (`0.0.0.0` for all interfaces)                                                                                                                 | local only (`0.0.0.0` in Docker)                                      |
| `PUBLIC_URL`      | Public game URL, e.g. `https://tyrants.example.com`, used in invitation links                                                                               | unset                                                                 |
| `ROOM_SECRET`     | Persistent random secret proving seat ownership across restarts; without it rooms still return after a restart, though anyone can claim to have been in one | unset (auto-generated on first Cloudflare deploy and kept afterwards) |
| `TRUST_PROXY`     | Proxy hops in front of the server for `X-Real-IP` / `X-Forwarded-For` rate limits                                                                           | `0`                                                                   |
| `ALLOWED_ORIGINS` | Comma-separated external origins allowed to connect (`*` for all); own origin is always allowed                                                             | none                                                                  |
| `LIST_ROOMS`      | `yes` lists open rooms to everyone; `no` requires a link or five-character code                                                                             | `yes` (`no` in Docker and Cloudflare)                                 |
| `MAX_ROOMS`       | Maximum concurrent rooms                                                                                                                                    | `300`                                                                 |
| `WEB_DIR`         | Folder holding the built static game                                                                                                                        | `apps/web/dist`                                                       |
| `SENTRY_DSN`      | Sentry project DSN for Node server crash reports (`SENTRY_ENVIRONMENT` labels them); Cloudflare sends no server errors                                      | unset                                                                 |

Client error and statistics keys (`VITE_SENTRY_DSN`, `VITE_POSTHOG_KEY`) are baked into the page at build time: pass them before `pnpm cloudflare` or as Docker `--build-arg`. See [telemetry.md](telemetry.md).

## Rate limits

| Scope                 | Limit (Node)                                                                    | Notes                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Per IP address        | 100 concurrent sockets; 12 new rooms burst then 3/min; 20 bad codes then 10/min | Cloudflare limits to ~120 connects/min per IP, and its 100-socket limit applies only to the list of rooms |
| Per player connection | 90 messages/s, 256 kB/s, 64 kB max single message                               | Applies to both servers                                                                                   |
| Per room              | 12 player sockets (6 seated), 6 watchers                                        | Excess watchers see that the room is full of viewers                                                      |
| Per watcher           | 30 messages burst, then 1/s (forwarded to host only)                            | Keeps spectators lightweight                                                                              |
