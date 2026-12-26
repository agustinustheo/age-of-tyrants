---
title: Work on the game
description: Run Age of Tyrants locally, explore the workspace, run tests and open visual dev pages.
---

# Work on the game

You need [Node](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io) 10. Read [AGENTS.md](../../../AGENTS.md) before changing code.

## Run it locally

```sh
pnpm install     # once
pnpm dev         # game with hot reload on port 5173, friends server on 5174
```

To test a production build:

```sh
pnpm start       # builds and serves at http://localhost:5173
pnpm host        # same, open to everyone on your local network
```

Set `PORT` to use another port. The game loads fonts from Google Fonts and falls back to a system serif offline.

`apps/web/dist` is a plain static folder that runs on any file server at any path. Only playing with friends needs a server. `apps/server/dist/main.js` bundles into one file with no runtime dependencies; after `pnpm build`, you can start it directly:

```sh
PORT=8080 node apps/server/dist/main.js --host
```

For public deployment, see [Run a server](./hosting.md). For Sentry and PostHog build keys, see [Reports and statistics](./telemetry.md).

## Workspace layout

Packages are imported by package name (such as `@tyrants/sim`) and consumed as TypeScript source, so only apps are built.

| Folder               | Contents                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `apps/web`           | Browser game: rendering, panels, mouse, keyboard, touch, menus, sound and saves               |
| `apps/server`        | Node server that serves the built web app and relays room messages                            |
| `apps/cloudflare`    | Cloudflare Worker and Durable Objects version of the same server                              |
| `apps/video`         | Scripts that record and edit the trailer from the real game                                   |
| `apps/docs`          | This VitePress documentation site and the model viewer                                        |
| `packages/sim`       | Deterministic simulation: rules, balance, maps, pathfinding, save format and computer players |
| `packages/net`       | Multiplayer match logic: turns, checksums, drift repair, seat proofs and spectating           |
| `packages/rooms`     | Shared server rules: room admission, limits and settings                                      |
| `packages/models`    | Procedural 3D models and skin painting built on Three.js                                      |
| `packages/assets`    | Paintings (`art/`) and public-domain audio (`audio/CREDITS.md`)                               |
| `packages/telemetry` | Error reports, bug reports and play statistics (sends nothing without keys)                   |
| `docs`, `scripts`    | Shared documentation images, hosting and telemetry guides, and balance scripts                |

## Commands

| Command                | What it does                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `pnpm dev`             | Runs the game with hot reload on port 5173 and the friends server on port 5174                         |
| `pnpm build`           | Builds the game, the docs and the server                                                               |
| `pnpm start`           | Builds and serves the game locally                                                                     |
| `pnpm host`            | Builds and serves the game on your local network                                                       |
| `pnpm cloudflare`      | Builds and deploys the game to Cloudflare (see [Run a server](./hosting.md))                           |
| `pnpm cloudflare:docs` | Builds these docs and deploys them to Cloudflare                                                       |
| `pnpm test`            | Runs all test suites                                                                                   |
| `pnpm typecheck`       | Type-checks all packages, apps and scripts                                                             |
| `pnpm lint`            | Runs oxlint with warnings treated as errors                                                            |
| `pnpm format`          | Formats every file with Prettier                                                                       |
| `pnpm format:check`    | Checks formatting without writing changes                                                              |
| `pnpm pace`            | Measures how quickly computer players develop                                                          |
| `pnpm person`          | Runs a scripted player of normal pace against the computer, with and without helper tools              |
| `pnpm battles`         | Plays full computer battles across chosen maps, sizes and levels and prints summaries                  |
| `pnpm levels`          | Matches two computer levels (or a level and the scripted person) and prints win counts and order rates |
| `pnpm everyone`        | Places the scripted person among several computers and logs who attacks whom                           |
| `pnpm calls`           | Compares battles with and without ally help calls                                                      |
| `pnpm teams`           | Runs team battles to check faction balance and allied coordination                                     |
| `pnpm watching`        | Runs the watch director on battles and logs camera cuts (`pnpm watching log=1`)                        |

## Tests and recordings

`pnpm test` guards simulation determinism, map generation, 3D model geometry, save compatibility, multiplayer sync and shared server rules across Node and Cloudflare. Recorded battles and maps live in `packages/sim/test/`, and recorded models and clipping checks live in `packages/models/test/`.

When a recording test differs, find out why before touching anything. Only re-record when a gameplay or visual change is intentional; the top comments in `packages/sim/test/record.ts` and `packages/models/test/record.ts` explain how.

## Visual dev pages

While `pnpm dev` runs, staging pages under `apps/web/dev/` let you inspect visuals directly:

- `dev/sheet.html`: units and buildings in-game
- `dev/scale.html`: units and buildings lined up at true scale
- `dev/creatures.html`: dinosaur species side by side
- `dev/frames.html`: rendered sprite sheet frames
- `dev/people.html`: men and women performing every task
- `dev/turns.html`: turning and facing checks

To spin individual 3D models interactively, open the [Model viewer](/models).
