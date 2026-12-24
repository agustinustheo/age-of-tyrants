# Running the server for friends

One small server does everything: it hands out the built game and passes messages between the players of a room. It needs no database and keeps nothing on disk. Friends open its address, or an invitation link, and play.

A room exists only on the server where it was opened. So one public server, whose address everybody uses, is what makes playing together simple.

## What it needs

- **One instance.** Rooms are in its memory, so two instances would not know each other's rooms. Do not add replicas.
- **WebSockets** at `/play`, on the same port as everything else.
- **HTTPS** in front of it. The hosts below do that. Pages then use `wss:` by themselves.
- About 60 MB of memory and hardly any processor time. The battle itself runs in the browsers. The first page load is under 1 MB, and music and sounds follow as they are needed. In a battle of six, each player uses less than 10 kB a second.

## Settings

All of them are environment variables, and all have a default.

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

1. `curl https://<address>/healthz` answers `{"ok":true,"rooms":0,"players":0}`.
2. Open the address, choose **Play with friends**, then **Open a new battle**.
3. Send yourself the link and open it on a phone that is not on your wifi. Both should be in the room.

## A page somewhere else

The built game can also lie on a plain file server and use this one for playing together:

```sh
VITE_GAME_SERVER=https://tyrants.example.com pnpm build
```

Then name the website of that page in `ALLOWED_ORIGINS`. A page served over `https:` can only use a server with `https:`.

Some websites do not let their pages connect anywhere else. Pages on claude.ai are among them. The game then says so and shows the address of the server, where it always works.

## What it does by itself

- **Restarts.** On `SIGTERM` it tells every page and stops within two seconds. The pages come back to the new server with their pass, and a battle goes on after a few seconds. So deploying during a battle costs a short pause.
- **Short drops.** Every four seconds it looks whether everyone is still there. A page that has lost its connection comes back by itself, and its seat is kept. A room in which everyone has dropped out waits 90 seconds.
- **Limits.** For each address: 100 connections at once, 12 new rooms and then 3 a minute, 20 wrong codes and then 10 a minute. For each connection: 90 messages and 256 kB a second, and 64 kB in one message. For each room: 12 connections, of which six have a seat.
- **Logs.** Starts, stops, how many rooms and players there are when that changes, and what was refused. No names, addresses, codes or messages.

## Charging for rooms, some day

`mayOpen` in `apps/server/src/rooms.ts` is the only place that decides whether a room may be opened, also after a restart. Whoever joins a room does not pass through it. Nothing like accounts or payments exists.
