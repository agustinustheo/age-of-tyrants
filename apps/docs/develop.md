---
title: Develop
description: Run Age of Tyrants locally, understand the workspace layout, commands, tests and visual dev pages.
---

# Develop

Age of Tyrants is a strict TypeScript pnpm workspace orchestrated by Turborepo, built with Vite and tested with Vitest. Read `AGENTS.md` in the repository root for architecture rules and coding conventions before editing code.

## Running locally

You need [Node](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io) 10.

```sh
pnpm install     # once
pnpm dev         # live web app on port 5173, friends server on port 5174
```

To test a production build locally:

```sh
pnpm start       # builds and serves at http://localhost:5173
pnpm host        # same, listening for everyone on your local network
```

Set `PORT` to use another port. The game loads fonts from Google Fonts and falls back to a system serif when offline.

`apps/web/dist` is a static folder that works on any plain file server at any path. Only playing with friends needs a server. `apps/server/dist/main.js` is bundled into a single dependency-free file; after `pnpm build`, you can start it directly with:

```sh
PORT=8080 node apps/server/dist/main.js --host
```

For production deployment (Cloudflare, Railway or Docker), see [Hosting](./hosting.md). For Sentry and PostHog build settings, see [Telemetry](./telemetry.md).

## Workspace layout

Packages are imported by package name (such as `@tyrants/sim`) and consumed as TypeScript source, so only apps are built.

| Folder               | Contents                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------- |
| `apps/web`           | Browser game: rendering, panels, mouse, keyboard, touch, menus, sound and saves               |
| `apps/server`        | Node server that serves the built web app and relays room messages                            |
| `apps/cloudflare`    | Cloudflare Worker and Durable Objects version of the same server                              |
| `apps/video`         | Scripts that record and edit the trailer from the real game                                   |
| `apps/docs`          | This VitePress documentation site, with the model viewer                                      |
| `packages/sim`       | Deterministic simulation: rules, balance, maps, pathfinding, save format and computer players |
| `packages/net`       | Multiplayer match logic: turns, checksums, drift repair, seat proofs and spectating           |
| `packages/rooms`     | Shared server rules: room admission, limits and settings                                      |
| `packages/models`    | Procedural 3D models and skin painting built on Three.js                                      |
| `packages/assets`    | Paintings (`art/` generated from `concept/`) and public-domain audio (`audio/CREDITS.md`)     |
| `packages/telemetry` | Error reports, bug reports and play statistics (sends nothing without keys)                   |
| `docs`, `scripts`    | Shared documentation images, hosting/telemetry notes and balance scripts                      |

## Commands

| Command                | What it does                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `pnpm dev`             | Runs the game with hot reload on port 5173 and the friends server on port 5174                         |
| `pnpm build`           | Builds the game, the docs and the server                                                               |
| `pnpm start`           | Builds and serves the game locally                                                                     |
| `pnpm host`            | Builds and serves the game to the local network                                                        |
| `pnpm cloudflare`      | Builds and deploys to Cloudflare (see [Hosting](./hosting.md))                                         |
| `pnpm cloudflare:docs` | Builds these docs and puts them on Cloudflare                                                          |
| `pnpm test`            | Runs all test suites                                                                                   |
| `pnpm typecheck`       | Type-checks all packages, apps and scripts                                                             |
| `pnpm lint`            | Runs oxlint with warnings treated as errors                                                            |
| `pnpm format`          | Formats every file with Prettier                                                                       |
| `pnpm format:check`    | Verifies formatting without writing changes                                                            |
| `pnpm pace`            | Measures how quickly computer players develop                                                          |
| `pnpm person`          | Runs a scripted player of normal pace against the computer, with and without helper tools              |
| `pnpm battles`         | Plays full computer battles across chosen maps, sizes and levels and prints summaries                  |
| `pnpm levels`          | Matches two computer levels (or a level and the scripted person) and prints win counts and order rates |
| `pnpm everyone`        | Places the scripted person among several computers and logs who attacks whom                           |
| `pnpm calls`           | Compares battles with and without ally help calls                                                      |
| `pnpm teams`           | Runs team battles to check faction balance and allied coordination                                     |
| `pnpm watching`        | Runs the watch director on battles and logs camera cuts (`pnpm watching log=1`)                        |

## Tests and recordings

`pnpm test` verifies:

- **31 whole recorded battles** and **110 recorded maps** in `packages/sim/test/` to catch unintended simulation or map drift
- **283 recorded models** in `packages/models/test/` (54 units, 6 shots, 39 nature models and 184 buildings), plus checks for mesh scale and weapon, cape or shield clipping
- Special gameplay mechanics, save compatibility, multiplayer matches with lag and dropped messages, and shared server behaviour across Node and Cloudflare

When a recording test fails, investigate why first. Only update recordings when a gameplay or visual change is intentional; the top comments in `packages/sim/test/record.ts` and `packages/models/test/record.ts` explain how.

## Visual dev pages

While `pnpm dev` is running, several staging pages under `apps/web/dev/` help inspect visuals:

- `dev/sheet.html`: units and buildings in-game
- `dev/scale.html`: units and buildings lined up at true scale
- `dev/creatures.html`: dinosaur species side by side
- `dev/frames.html`: rendered sprite sheet frames
- `dev/people.html`: men and women performing every task
- `dev/turns.html`: turning and facing checks

To inspect individual 3D models interactively, open the [Model viewer](./models.md).
