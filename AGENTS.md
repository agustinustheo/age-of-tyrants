# Working on Age of Tyrants

A real-time strategy game in the browser. [README.md](README.md) says what the game is and lists the commands.

## Layout

| Folder               | What belongs there                                                                                                                                                                                                                          | May import                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `packages/sim`       | Rules, balance, maps, computer players, the format of a saved battle                                                                                                                                                                        | nothing                                                                   |
| `packages/net`       | Matches between players, and every message that crosses the network                                                                                                                                                                         | sim                                                                       |
| `packages/rooms`     | What every server has to do: who gets into a room, how much anyone may ask, how settings are read. No Node in it                                                                                                                            | net (`/relay`) only                                                       |
| `packages/models`    | 3D models and how they are painted                                                                                                                                                                                                          | sim, three                                                                |
| `packages/assets`    | The only home of pictures and sounds                                                                                                                                                                                                        | nothing                                                                   |
| `packages/telemetry` | Error reports, bug reports and play statistics. The only code that knows Sentry and PostHog                                                                                                                                                 | nothing                                                                   |
| `apps/web`           | Everything with a page: drawing, panels, input, menus, sound, storage                                                                                                                                                                       | every package                                                             |
| `apps/desktop`       | The game as an app for Mac, Windows and Linux, without a browser. It is written in Blood, a workspace of its own with its own copy of the rules, that has to play like `packages/sim` to the last digit: its README says how to check that. | the recordings, models, pictures and style sheets of the others, as files |
| `apps/docs`          | The website with the docs: the pages in Markdown, their look, the trailer and the model viewer                                                                                                                                              | sim, models, assets                                                       |
| `apps/server`        | Serves the build and passes messages on. It does not know the game                                                                                                                                                                          | net (`/relay`), rooms and telemetry (`/server`) only                      |
| `apps/cloudflare`    | The same as a Worker of Cloudflare: an object for each room, and one that knows of them all                                                                                                                                                 | net (`/relay`) and rooms only                                             |

Import a package by its name (`@tyrants/sim`), never by a path into it. What it offers is in its `src/index.ts`. Packages are used as TypeScript source, so only the apps are built.

In `apps/web/src`:

| Folder            | Contents                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| `main.ts`         | Start-up                                                                                                       |
| `game/`           | `Game`, which holds the state, and what the player does: select, give orders, build. `loop.ts` runs the frames |
| `screens/`        | Title, setup, and what their buttons do (`actions.ts`)                                                         |
| `dialogs/`        | Game menu, help, tech tree, end of a battle                                                                    |
| `online/`         | Finding friends, the room, and the match while it runs                                                         |
| `hud/`            | The panels around the battlefield                                                                              |
| `input/`          | Mouse, touch, wheel, keyboard                                                                                  |
| `view/`           | Draws the battlefield. `view/sprites/` turns the 3D models into pictures                                       |
| `watch/`          | A battle that is watched: the scout finds what happens, the director chooses, the crane moves the camera       |
| `telemetry/`      | What the game reports and counts, and what happens after an error                                              |
| `audio/`          | Effects and music                                                                                              |
| `saves/`          | Saved battles: where they are kept, what replaces what, files, and saving the running one                      |
| `page/storage.ts` | Everything else kept in the browser                                                                            |

## Rules

- **The simulation is deterministic.** Players only send each other orders, so the same orders must give the same battle on every computer, to the last digit. In `packages/sim` use `world.R` for chance and `exact.ts` instead of `Math.sin`, `Math.hypot` and the like. Never use `Math.random`, dates, or anything from the page. The order of units in a list matters too.
- **The desktop app gets every change too.** `apps/desktop` has its own copy of the rules, the online play and the pages, written in Blood. `pnpm test` starts with `pnpm ported`, which fails when a file it was copied from has changed. Make the same change there in the same pull request, then note the file as done: `apps/desktop/README.md` says how. Never note a file without looking whether the app needs the change.
- **Recordings guard it.** Tests compare battles, maps and models with recordings. When one differs, find out why. Record again only when the change is meant to change play or looks: the first lines of `test/record.ts` in `packages/sim` and `packages/models` say how.
- **Old maps stay as they were.** `cfg.land` in a battle says which rules laid out its map and set the distances computer players think in: `map/generate.ts` and `limits.ts`. The table is `LANDS` in `data/land.ts`: 2 is the first wide land of Standard and Large, 3 is the small land with fish near every shore and a pond near every home, 4 is the wide land with the same, and 5 is the vast land of today's Standard and Large, with twice the tiles, where every seed draws a land of its own (`map/vast/`) and throws unfair ones away. New battles get 3 or 5. Without a number a battle keeps the first rules, as every old save does. Change a map, or the tiles of a size, only behind a new number: players with different versions meet in a room, and the number is how they notice (`packages/net/src/messages/field.ts`).
- **`apps/web/dist` stays a static folder.** It must work on any plain file server, at any path, without `apps/server`. Keep addresses relative, and get pictures and sounds from `@tyrants/assets`.
- **The game and its docs are two websites.** `apps/web/dist` works alone, so nothing in it may need the docs. Help on the title screen leads to them: the address is `link rel=help` in `apps/web/index.html`, and the way back is `GAME` in `apps/docs/.vitepress/places.ts`.
- **The pages in `apps/web/dev` are for us.** `pnpm dev` shows them, and `pnpm --filter @tyrants/web stages` builds them into `apps/web/dev/dist`. No other build has them, so they never reach a website.
- **Only the page of the model viewer loads three.js.** `ModelViewer.vue` fetches the viewer when it is on the screen. Import nothing from `@tyrants/models` or three anywhere else in `apps/docs`. `docs/hosting.md` and `docs/telemetry.md` are pages of the docs too, so write their text there.
- **Old saves and settings must load.** Keep the `tyrants.*` names in `page/storage.ts`, the `tyrants` database in `saves/shelf.ts` and the format in `packages/sim/src/save.ts` readable. When the format gains something, teach `check-save.ts` about it, and raise `SAVE_FORMAT` if an older game could not open it.
- **A code never opens a room by itself.** Only the servers do, and they ask `mayOpen` in `packages/rooms/src/open.ts`. Who cannot come in hears why: the reasons are in `packages/net/src/messages/relay.ts` and their words in `online/words.ts`.
- **Both servers behave the same.** What one of them must do is tested for both in `packages/rooms/test/suite.ts`. A room on Cloudflare sleeps and forgets its memory: use no timers there, pin what it needs to its connections, and write to storage rarely. `docs/hosting.md` says what the free plan holds, and every message to the server counts.
- **Nobody waits for those who watch friends.** They get an exact copy of the battle (`packages/sim/src/copy.ts`) and play the same turns: `packages/net/src/match/watching.ts`. When the world remembers something new between two ticks that its save leaves out, the copy has to carry it: the `copy-*` tests in `packages/sim` find that. A save is not enough, because it rounds.
- **Secrets stay at home.** Everyone in a room hears every message. A player shows whose seat it is with `packages/net/src/match/proof.ts`, never by sending the key.
- **Check what comes from outside.** Network messages pass `packages/net/src/messages`, and orders pass `World.exec`. Never trust their types.
- **Reports hold nothing private.** No names, chat, typed text or room codes. A build without keys sends nothing. When you add an event or a fact, add it to `docs/telemetry.md` too. Do not swallow an error that matters: `telemetry.report` it.
- **The player's word goes first.** Villagers who work by themselves (`steady.ts`) mark what they chose with `auto`, and change only that. An order from the player clears the mark: every new command that moves villagers calls `ordered`.
- **Soldiers fight on land, ships at sea.** Which enemies across the shore a unit goes for by itself is in `packages/sim/src/shore.ts`, and who of a computer player answers a raid is in `ai/raiders.ts`. An order of a player never asks either.
- **Computer players have hands.** Whatever they order goes through `act` in `packages/sim/src/ai/hands.ts`, which counts it as a person's actions, and new work gets a line in `JOBS` in `ai/think.ts`. Only Tyrant may have more than a person has. After a change to them run `pnpm levels` and look at who wins.
- **Allies agree, and see no more than before.** What computers on one side do together is in `ai/allies.ts` (attacks) and `ai/guard.ts` (help), and how often is a number for each level there. Everyone for themselves never gets into either. After a change to a faction run `pnpm teams` and `pnpm teams each=1`: every faction should win between 42 and 58 of 100, and its line in `perks` has to say what it has.
- **Nobody hangs on without hope, nobody falls who could go on, and every battle ends.** Who is beaten, and who can still build up again, is only in `packages/sim/src/beaten.ts`. Change the models in `packages/sim/spec` with it, and run `packages/sim/spec/check.sh`: TLA+ goes through every way a battle can end, and the CI does it too.
- **Watching changes nothing.** `watch/` only reads the world, so a battle is the same with and without viewers. A battle is watched when every seat has a computer, or by someone without a seat in a room of friends. After a change to the director run `pnpm watching log=1` and read what it shows.
- **One place decides where the player is.** `Game.place` is the title, a room, a battle and so on. Only the methods of `Game` change it.
- Types are strict. No `any`, no `@ts-ignore`. Files import each other with the `.ts` ending and without cycles.
- Text that players read is plain and short, without jargon.

## Before you commit

Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm format`. For anything you can see, also look at it in a browser. `window.game` is the running `Game`, for scripts and the console.

Where builds run on another machine, this brings the result back:

```sh
pnpm exec sh -c 'pnpm build >&2; tar cz apps/web/dist apps/docs/dist apps/server/dist | base64' | base64 -d | tar xz
PORT=5173 node apps/server/dist/main.js
```

A commit message is one line in the imperative.
