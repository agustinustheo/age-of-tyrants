# Error reports, statistics and bug reports

**A build made without keys sends nothing at all.** There are no keys in this repository, `pnpm dev` never sends telemetry even when keys are present, and without keys the privacy toggle stays hidden while **Report a bug** offers only copy or download.

## The quick way

Put your keys in `apps/web/.env.production.local` (ignored by Git) before running `pnpm build`:

```sh
VITE_SENTRY_DSN=https://…
VITE_POSTHOG_KEY=phc_…
```

- **Sentry** receives crash reports and player-submitted bug reports.
- **PostHog** receives a small fixed list of battle events.

If `pnpm` runs builds on another machine, pass the keys inside the build command and verify them with `grep -rl ingest apps/web/dist`:

```sh
pnpm exec sh -c 'export VITE_SENTRY_DSN=… VITE_POSTHOG_KEY=…; pnpm build >&2; tar cz apps/web/dist apps/server/dist | base64' | base64 -d | tar xz
```

With Docker, pass `VITE_` keys as `--build-arg` (see [hosting.md](hosting.md)). Leave `SENTRY_AUTH_TOKEN` out of Docker build args, since image build arguments are not secret.

Every report tags its release from `package.json` and Git commit, such as `age-of-tyrants@1.1.0+acd82ca`.

## What gets sent

### Errors

- Uncaught errors and unhandled promise rejections.
- Errors in the frame loop or online turn step (the player sees an error box and the battle autosaves if possible).
- Battles that fail to open, or browsers without WebGL.
- Non-fatal warnings: lost WebGL context, failed workers, missing audio, damaged saves, unreadable peer messages and multiplayer desyncs (reported by both the host and the repaired client).

Rate cap: at most 3 copies of the same error per visit (at least 1 minute apart, carrying a `times` count), and at most 25 errors per visit. Browser extension errors are dropped.

Context attached to errors: build release, location (`where`, `place`), map, size, mode (`solo`, `friends`, `watch`), seed, tick, speed, start, factions and sides, unit and building counts, screen size, pixel ratio, touch flag, GPU string, browser and the last 30 game steps (such as `setup` or `battle_started`).

### Bug reports

Opened via `F8` (including on the title screen), the Game menu or the crash box. Players write a note, choose whether to attach a panel-free battlefield screenshot and `battle.json` (with players anonymised to Player 1, Player 2 and so on), review the full list of attached facts and press Send (or copy/download if sending is off or blocked). A report written after an error links directly to that error in Sentry.

## Privacy

- **Never sent:** player names, chat, room codes, typed text outside bug reports, page URLs or cookies. Error messages are scrubbed of room codes and URLs before leaving the browser.
- **No tracking across visits:** no cookies, no session recordings, no click heatmaps and no person profiles. PostHog receives a fresh random ID per tab that disappears when closed.
- **IP addresses and location:** the game asks neither service to store IP addresses and sends `0.0.0.0` to PostHog. Web servers still see the connecting IP on arrival, and **Sentry infers rough city, region and country** unless you add the rule `[Remove] [Anything] from [$user.geo.**]` under **Security & Privacy, Advanced Data Scrubbing**. Also enable **Prevent Storing of IP Addresses** in Sentry and **Discard client IP data** in PostHog.
- **Player choice:** browsers with Do Not Track or Global Privacy Control send nothing unless opted in. **Share errors and play statistics** in the Game menu and bug box toggles both (stored in `tyrants.share`). Manual bug reports still send when the player clicks Send.
- **Zero blocking:** Sentry loads 15 seconds after start (or on first need) and never stalls gameplay. Ad blockers or strict hosts silently drop requests.

## Finding reports and wiring in code

- **Bug reports:** Sentry **User Feedback** in project `age-of-tyrants`, with screenshot and `battle.json` attached. Check the **Spam** folder too (turn off **Enable Spam Detection** in Feedback settings if legitimate reports get archived). Open a `battle.json` by running the matching build and choosing **Saved battles, Open a battle from a file**.
- **Errors:** Sentry **Issues**, searchable by tags like `where:"the frame loop"`, `map:fjord` or `mode:friends`.
- **Statistics:** PostHog project "Age of Tyrants", filtered by `environment = production`.
- **In the code:** only `packages/telemetry` knows Sentry and PostHog. The web app calls `telemetry.report`, `telemetry.track` and `telemetry.send` from `apps/web/src/telemetry`; none throw or block. The simulation imports nothing from telemetry.

## Settings

| Variable                                            | Scope       | Meaning                                                                                                    |
| --------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------- |
| `VITE_SENTRY_DSN`                                   | Web build   | Sentry project DSN (public); enables error and bug reports                                                 |
| `VITE_POSTHOG_KEY`                                  | Web build   | PostHog public key (`phc_…`); enables battle statistics                                                    |
| `VITE_POSTHOG_HOST`                                 | Web build   | PostHog endpoint (defaults to `https://us.i.posthog.com`)                                                  |
| `VITE_ENVIRONMENT`                                  | Web build   | Environment tag on client reports (defaults to `production`)                                               |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Web build   | Uploads source maps to Sentry during build without shipping maps in `dist` (`SENTRY_AUTH_TOKEN` is secret) |
| `GIT_COMMIT`                                        | Web build   | Commit hash used in the release tag whenever set, overriding `.git`                                        |
| `SENTRY_DSN`                                        | Node server | Sentry DSN for server crash reports (`apps/cloudflare` sends none)                                         |
| `SENTRY_ENVIRONMENT`                                | Node server | Environment label for server crash reports                                                                 |

## Events

Every event is typed in `packages/telemetry/src/events.ts` and carries `release` and `environment`.

| Event             | When                                                   | Properties                                                                |
| ----------------- | ------------------------------------------------------ | ------------------------------------------------------------------------- |
| `game_loaded`     | Title screen appears                                   | `seconds`, `touch`, `screen`                                              |
| `battle_started`  | New battle begins                                      | `battle`, `seconds_to_open`                                               |
| `battle_loaded`   | Saved battle opens                                     | `battle`, `seconds_to_open`, `minutes_in`                                 |
| `battle_saved`    | Manual save (autosaves excluded)                       | `battle`, `minutes_in`                                                    |
| `battle_finished` | Won, lost or left (including tab close)                | `battle`, `result`, `why`, `minutes`, `minutes_played`, `fps`, `fps_low`  |
| `watch_started`   | Watching computers or friends begins                   | `battle`, `seconds_to_open`, `minutes_in`, `limit`                        |
| `watch_finished`  | Watched battle ends (`over`) or viewer leaves (`left`) | `battle`, `result`, `why`, `minutes`, `minutes_watched`, `fps`, `fps_low` |
| `room_joined`     | Player takes a seat in a friend's room                 | `players`                                                                 |
| `join_failed`     | Could not open or join a room                          | `reason`                                                                  |
| `error_shown`     | Error dialog displayed to player                       | `where`                                                                   |

- **`battle` fields:** `mode` (`solo`, `friends`, `watch`), `map`, `size`, `faction` (`none` when watching), `players`, `people`, `difficulty` (hardest computer, or `none`) and `start`. Watched friend matches use `mode: "watch"` with `people > 0` and never emit `battle_*` events.
- **`fps_low`:** frame rate of the slowest twentieth of frames (watched battles on phones cap around 30 fps).
- **`join_failed` reasons:** `bad_code`, `no_server`, `missing`, `over`, `away`, `full`, `begun`, `crowded`, `busy`, `many`, `site`, `stopping`, `today`, `idle`, `lost`, `no_answer`, `refused`.
