# Running the server for friends

One small server does everything: it hands out the built game and passes messages between the players of a room. Friends open its address, or an invitation link, and play.

A room exists only on the server where it was opened. So one public server, whose address everybody uses, is what makes playing together simple.

There are two servers that do the same for players. The one for **Cloudflare** costs nothing, needs no computer of yours and is always awake. The one for **your own computer, Railway or Docker** has no daily limit.

## Cloudflare

You need a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up). Then, in this folder:

```sh
pnpm install
pnpm cloudflare
```

That builds the game and puts it on Cloudflare. The first time, a page opens in the browser to log in and allow it, and the terminal asks for the name of your address. The game is then at `https://age-of-tyrants.<that name>.workers.dev`. The same command later puts a new version there.

Where `pnpm` runs builds on another machine, bring the build back as [AGENTS.md](../AGENTS.md) shows, with `VITE_MODEL_VIEWER=off` before `pnpm build`, then run `node apps/cloudflare/deploy.ts` here.

The model viewer is only for those who work on the game, so a public website goes without it: `pnpm cloudflare` builds with `VITE_MODEL_VIEWER=off`, and `deploy.ts` refuses a build that still has it. The Docker image leaves it out too.

For error reports and statistics, set `VITE_SENTRY_DSN` and `VITE_POSTHOG_KEY` when you build: see [telemetry.md](telemetry.md). They are part of the page, so Cloudflare itself needs no keys. The server on Cloudflare sends no reports of its own.

### Settings on Cloudflare

They are in `vars` in `apps/cloudflare/wrangler.jsonc`: `PUBLIC_URL`, `ALLOWED_ORIGINS`, `LIST_ROOMS` (here `no`) and `MAX_ROOMS`. The [table below](#settings) says what they mean. Deploy again after a change. `https://<address>/healthz` says when one of them is wrong.

`ROOM_SECRET` is not in the repository. The first deploy makes a random one and stores it at Cloudflare, and later ones leave it alone.

For a domain of your own, which has to be on Cloudflare, open the Worker on the website and choose **Settings, Domains & Routes, Add, Custom domain**.

### What the free plan holds

Cloudflare counts 20 messages to a room as one request, and allows 100,000 requests a day. Messages to players, and the files of the game, are not counted. Measured at the speed a battle starts with:

| Battle      | Messages a second to the server | Hours of battle a day |
| ----------- | ------------------------------- | --------------------- |
| Two players | 9.4                             | about 59              |
| Six players | 15.0                            | about 37              |

These hours are for all rooms together. Reckon with 28 to be safe: that is how long rooms may be awake in a day, and Cloudflare could count a room as awake for the whole battle. By its documentation it does not count the time between two messages, which is nearly all of it.

People who only watch cost next to nothing. A watcher sends about one message every eight seconds, and the battle comes to them in messages that are not counted. Measured in rooms with as many watchers as fit:

| Battle on a large map | Without watchers       | With six watchers                       |
| --------------------- | ---------------------- | --------------------------------------- |
| Two players           | 9.7 messages a second  | 9.8 from the players, 0.8 from all six  |
| Six players           | 16.4 messages a second | 16.8 from the players, 0.8 from all six |

So six people who watch take about 7 to 9 percent of the hours above. They do not keep a room open: when the last player has left, it closes.

When the day's share is used up, players read that online play is full for today and when it opens again. That is at midnight UTC. Battles against the computer go on. The paid plan of Cloudflare has no daily limit.

### What is different there

- A room stays when its server restarts, because it is stored. A new version of the code interrupts a battle for a few seconds, and pages are not told beforehand.
- A room in which no battle has run for three hours is closed, so that forgotten tabs do not use up the day.
- One address on the internet may connect about 120 times a minute, and is not held to 100 connections at once.
- It writes nothing down. `observability` in `wrangler.jsonc` turns that on, but then addresses and room codes are in the logs.

### Trying it on this computer

After `pnpm build`:

```sh
cd apps/cloudflare
node node_modules/wrangler/bin/wrangler.js dev --port 8787
```

## People who watch

The link of a room lets anyone watch who has no seat in it. They get an exact copy of the battle from the host's page and then play the same turns by themselves, so nobody waits for them. The server only passes the copy on.

Measured in a battle of six on a large map with about 600 units:

- The copy is 960 kB, or 220 kB as it is sent, in 14 pieces over a second and a half.
- Making it takes the host's page about 20 thousandths of a second, on a fast computer. The longest time between two pictures there went from 12 to about 40 thousandths of a second. All who come within ten seconds share one copy, and nobody gets a new one more than once in ten seconds.
- With the page at hand, a watcher is in the battle after 3 seconds on a fast computer, 8 on a slow phone with a good network, and 10 on a slow phone with 100 kB a second.
- After that a watcher hears less than 10 kB a second.

## Your own server

### What it needs

- **No database and no disk.** It keeps nothing.
- **One instance.** Rooms are in its memory, so two instances would not know each other's rooms. Do not add replicas.
- **WebSockets** at `/play`, on the same port as everything else.
- **HTTPS** in front of it. The hosts below do that. Pages then use `wss:` by themselves.
- About 60 MB of memory and hardly any processor time. The battle itself runs in the browsers. The first page load is under 1 MB, and music and sounds follow as they are needed. In a battle of six, each player uses less than 10 kB a second.

## Settings

For your own server they are environment variables. All have a default.

| Variable          | Meaning                                                                                                                                                                                                          | Default                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `PORT`            | Port to listen on. Most hosts set it                                                                                                                                                                             | 5173, in the image 8080                |
| `HOST`            | Address to listen on. `0.0.0.0` is every one of them                                                                                                                                                             | this computer, in the image everything |
| `PUBLIC_URL`      | Where players open the game, like `https://tyrants.example.com`. Invitations from pages elsewhere lead there                                                                                                     | on Railway its own domain, else unset  |
| `ROOM_SECRET`     | A long random text that stays the same. With it, only someone who was in a room can bring it back after a restart. Without it rooms come back too, but anyone can claim to have been in one                      | unset                                  |
| `TRUST_PROXY`     | Number of proxies in front of the server that tell it who is asking (`X-Real-IP` or `X-Forwarded-For`). The limits below count per address, so behind a proxy this must be right, or all players share one limit | on Railway 1, else 0                   |
| `ALLOWED_ORIGINS` | Other websites whose pages may use this server, with commas between them, like `https://me.github.io`. `*` allows all. The server's own pages always may                                                         | none                                   |
| `LIST_ROOMS`      | `yes` shows every open battle to everyone who opens the game. With `no` only those with the link or the code can join                                                                                            | `yes`, in the image `no`               |
| `MAX_ROOMS`       | Most rooms at once                                                                                                                                                                                               | 300                                    |
| `WEB_DIR`         | Folder with the built game                                                                                                                                                                                       | `apps/web/dist`                        |
| `SENTRY_DSN`      | Sends crashes of the server to this Sentry project. `SENTRY_ENVIRONMENT` labels them                                                                                                                             | unset: nothing is sent                 |

Make a secret with `openssl rand -hex 32`.

Error reports and play statistics of the game itself are settings of the build: `VITE_SENTRY_DSN`, `VITE_POSTHOG_KEY` and the others in [telemetry.md](telemetry.md). On Railway add them as variables of the service. With Docker pass them as `--build-arg`. Without them the game sends nothing.

## Railway

`railway.json` and the `Dockerfile` in the repository hold the rest: how to build, the health check, one instance, and ten seconds to say goodbye before a restart.

With the [Railway CLI](https://docs.railway.com/cli), in this folder:

```sh
railway login
railway init                                              # makes a new project
railway add --service tyrants --variables "ROOM_SECRET=$(openssl rand -hex 32)"
railway link                                              # choose the project and the service "tyrants"
railway domain                                            # gives the service an address
railway up                                                # sends this folder, builds it and starts it
```

Or on the website: **New Project**, **Deploy from GitHub repo**, choose the repository. Then in the service add the variable `ROOM_SECRET`, and under **Settings, Networking** choose **Generate Domain**. Railway deploys again on every push.

Railway tells the server its port and its domain, and the server believes Railway's proxy about who is asking, so nothing else has to be set. With a domain of your own, also set `PUBLIC_URL` to it.

Leave **Serverless** off. A sleeping service would forget its rooms.

## Any other host with Docker

```sh
docker build -t tyrants .
docker run -d --name tyrants --restart unless-stopped --stop-timeout 10 -p 127.0.0.1:8080:8080 \
  -e PUBLIC_URL=https://tyrants.example.com \
  -e ROOM_SECRET=<your secret> \
  -e TRUST_PROXY=1 \
  tyrants
```

Put a proxy with HTTPS in front of it. With [Caddy](https://caddyserver.com) this is the whole configuration:

```
tyrants.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

With nginx, WebSockets need three lines of their own:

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

Without a proxy, for people on the same network, `-p 8080:8080` and no `TRUST_PROXY` is enough.

## Check that it works

1. `curl https://<address>/healthz` answers `{"ok":true,"rooms":0,"players":0}`, on Cloudflare only `{"ok":true}`.
2. Open the address, choose **Play with friends**, then **Open a new battle**.
3. Send yourself the link and open it on a phone that is not on your wifi. Both should be in the room.

## A page somewhere else

The built game can also lie on a plain file server and use this one for playing together:

```sh
VITE_GAME_SERVER=https://tyrants.example.com pnpm build
```

Then name the website of that page in `ALLOWED_ORIGINS`. A page served over `https:` can only use a server with `https:`.

Some websites do not let their pages connect anywhere else. Pages on claude.ai are among them. The game then says so and shows the address of the server, where it always works.

## What your own server does by itself

- **Restarts.** On `SIGTERM` it tells every page and stops within two seconds. The pages come back to the new server with their pass, and a battle goes on after a few seconds. So deploying during a battle costs a short pause.
- **Short drops.** Every four seconds it looks whether everyone is still there. A page that has lost its connection comes back by itself, and its seat is kept. A room in which everyone has dropped out waits 90 seconds.
- **Limits.** For each address: 100 connections at once, 12 new rooms and then 3 a minute, 20 wrong codes and then 10 a minute. For each connection: 90 messages and 256 kB a second, and 64 kB in one message. For each room: 12 connections of players, of which six have a seat, and 6 of people who only watch. A watcher may send 30 messages and then one a second, and only the host hears them. Whoever comes after the sixth reads that as many people watch as may, and can try again later.
- **Logs.** Starts, stops, how many rooms and players there are when that changes, and what was refused. No names, addresses, codes or messages.

## Charging for rooms, some day

`mayOpen` in `packages/rooms/src/open.ts` is the only place, for both servers, that decides whether a room may be opened, also after a restart. Whoever joins a room does not pass through it. Nothing like accounts or payments exists.
