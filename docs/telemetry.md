# Error reports, statistics and bug reports

The game can send three things:

- **Errors** to [Sentry](https://sentry.io), when something in the code fails.
- **Bug reports** to Sentry, when a player writes one and presses Send.
- **Play statistics** to [PostHog](https://posthog.com): a few events about battles.

**A build made without keys sends nothing at all.** There are no keys in this repository. Without them the switch in the game menu is hidden, and "Report a bug" only offers to copy or download the report. `pnpm dev` never sends anything, even with keys.

## Settings

The web game takes them when it is built:

| Setting                                             | What it is                                                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `VITE_SENTRY_DSN`                                   | Address of the Sentry project. Turns on error and bug reports                                                    |
| `VITE_POSTHOG_KEY`                                  | Public key of the PostHog project (`phc_…`). Turns on statistics                                                 |
| `VITE_POSTHOG_HOST`                                 | Where PostHog is, if not `https://us.i.posthog.com`                                                              |
| `VITE_ENVIRONMENT`                                  | Label on everything that is sent. `production` if it is not set                                                  |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Together they send the source maps to Sentry, so that errors show the real code. The maps never end up in `dist` |
| `GIT_COMMIT`                                        | The commit, for a build without Git at hand                                                                      |

Put them in `apps/web/.env.production.local`, which Git ignores, or in the environment of the build. The first two are public: everybody can read them in the built game. `SENTRY_AUTH_TOKEN` is secret.

Where `pnpm` runs builds on another machine, that machine does not see the environment of yours. Set them inside the command, as here, and check the result with `grep -rl ingest apps/site/dist`:

```sh
pnpm exec sh -c 'export VITE_SENTRY_DSN=… VITE_POSTHOG_KEY=…; pnpm build >&2; tar cz apps/web/dist apps/server/dist | base64' | base64 -d | tar xz
```

The server in `apps/server` reads its own settings when it starts: `SENTRY_DSN` turns on reports of its crashes, and `SENTRY_ENVIRONMENT` labels them. The one in `apps/cloudflare` sends nothing.

With Docker, pass the `VITE_` settings as `--build-arg`, and on Railway add them as variables of the service: see [hosting.md](hosting.md). `SENTRY_AUTH_TOKEN` is left out there, because the arguments of an image are not secret, so such a build sends no source maps.

Every report names its build, like `age-of-tyrants@1.1.0+acd82ca`: the version in `package.json` and the commit.

## Errors

These are sent:

- errors and rejected promises that nothing catches;
- errors in the frame loop and in the beat of an online battle. The player sees a box, and the battle is saved beside the older saves if it still works;
- a battle that does not open, or a browser without 3D graphics;
- and, as warnings, things the game lives with: graphics taken away by the browser, workers that do not run, music or sounds that do not load, a battle the browser did not keep or that is damaged, messages from other players that cannot be read, and battles between friends that drift apart (by the host who noticed, and by the player who was repaired).

The same error is sent at most three times in a visit, at least a minute apart, with the number of times it came (`times`). One visit sends at most 25. Errors of browser extensions are left out.

With each go: the build, where in the game it was (`where`, `place`), map, size, solo, friends or watch, seed, game tick, speed, start, factions and sides, how many units and buildings, screen size, pixel ratio, touch, graphics chip, browser, and the last 30 steps, such as `setup` or `battle_started`.

## Bug reports

**Report a bug** is in the game menu, in the box after an error, and on **F8**, also on the title screen. The player writes a text and chooses whether to add a picture of the battlefield and the battle itself. "Show everything that is sent" lists the rest: the same facts as above. If it cannot be sent, they can copy or download it.

The picture shows the battlefield without the panels, so neither names nor chat are in it. People in the battle are called Player 1, Player 2 and so on in the attached file.

## Events

| Event             | When                                                                | Properties                                                                  |
| ----------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `game_loaded`     | The title screen is up                                              | `seconds`, `touch`, `screen`                                                |
| `battle_started`  | A new battle begins                                                 | the battle, `seconds_to_open`                                               |
| `battle_loaded`   | A saved battle is opened                                            | the battle, `seconds_to_open`, `minutes_in`                                 |
| `battle_saved`    | The player saves by hand. Automatic saves are not counted           | the battle, `minutes_in`                                                    |
| `battle_finished` | Won, lost, or left: also when the page closes                       | the battle, `result`, `why`, `minutes`, `minutes_played`, `fps`, `fps_low`  |
| `watch_started`   | Someone begins to watch a battle, of computer players or of friends | the battle, `seconds_to_open`, `minutes_in`, `limit`                        |
| `watch_finished`  | It is over (`result` is `over`), or the player leaves it (`left`)   | the battle, `result`, `why`, `minutes`, `minutes_watched`, `fps`, `fps_low` |
| `room_joined`     | The player has a seat in a friend's room                            | `players`                                                                   |
| `join_failed`     | They did not get into a room, or could not open one                 | `reason`: see below                                                         |
| `error_shown`     | The game told the player that something went wrong                  | `where`                                                                     |

The reasons of `join_failed` are `bad_code`, `no_server` (no way to other players), the answers of the server (`missing`, `over`, `away`, `full`, `begun`, `crowded` (as many people watch as may), `busy`, `many`, `site`, `stopping`, `today`, `idle`, and `lost` for no answer), `no_answer` (the host is silent) and `refused` (by the host).

"The battle" is `mode` (`solo`, `friends` or `watch`), `map`, `size`, `faction`, `players`, `people`, `difficulty` (the hardest computer player) and `start`. When friends are watched, `mode` is `watch` and `people` is not 0. `fps_low` is the pace of the slowest twentieth of all pictures. On a phone a battle that is watched is drawn about 30 times a second at most. Every event also has `release` and `environment`.

A battle that is only watched never counts as played: it has the mode `watch`, the faction `none` and the two events above, and none of the others.

The list is in `packages/telemetry/src/events.ts`, with types: an event that is not there does not compile.

## Privacy

- Never sent: names, chat, room codes, typed text (except a bug report), the address of the page, cookies. Texts of errors are cleaned of codes and addresses on the way out.
- No cookies, no recording of the screen, no counting of clicks or pages. PostHog gets a random number that lasts until the page closes, so two visits cannot be linked. No person profiles.
- The game asks neither service to keep the player's internet address or to look up a place, and the events for PostHog carry `0.0.0.0` in its stead. Both services still see the address when a message arrives, as every web server does.
- **Sentry adds a rough place anyway.** It works out the city, region and country from the connection and keeps them with each error, even when it does not keep the address. The game cannot turn this off. To stop it, add the rule `[Remove] [Anything] from [$user.geo.**]` under **Security & Privacy**, **Advanced Data Scrubbing** in the Sentry project.
- To be sure that no address is kept, also turn on **Prevent Storing of IP Addresses** in the Sentry project and **Discard client IP data** in the PostHog project.
- A browser with Do Not Track or Global Privacy Control sends no errors and no statistics, unless the player turns them on.
- **Share errors and play statistics** in the game menu and in the bug report box turns both off. The choice is kept in the browser as `tyrants.share`. A bug report that a player sends by hand goes out either way.

The game loads Sentry's code 15 seconds after the start, or when it is first needed, and never waits for it. If an ad blocker or the rules of a page stop the messages, as on claude.ai, nothing happens and the player notices nothing.

## Finding things

- **Bug reports**: in Sentry, **User Feedback**, project `age-of-tyrants`. The picture and `battle.json` are attached. A report written after an error links to that error. Look in its **Spam** folder too: Sentry sorts reports by itself, and the test report was archived on arrival. **Enable Spam Detection** in the project's Feedback settings turns that off.
- **Errors**: **Issues** in the same project. Search with tags, like `where:"the frame loop"`, `map:fjord` or `mode:friends`.
- **To open a battle from a report**: download `battle.json`, start the same build, and choose **Saved battles**, **Open a battle from a file**.
- **Statistics**: in PostHog, the project "Age of Tyrants". Filter on `environment = production` to leave tests out.

## In the code

Only `packages/telemetry` knows the two services. The game calls `telemetry.report`, `telemetry.track` and `telemetry.send` from `apps/web/src/telemetry`, none of which throw or wait. The simulation knows nothing about it.
