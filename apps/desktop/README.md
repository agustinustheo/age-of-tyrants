# Age of Tyrants for the desktop

A full, deterministic, wire-compatible implementation of **Age of Tyrants** in [Blood](https://github.com/anomalyco/blood) (`0.0.23`), covering the simulation, map generators, computer players, JSON save/copy formats, multiplayer lockstep & spectator protocol, room rules, verification CLI, and a client for Mac, Windows and Linux that looks and plays like the web client.

## Workspace Layout

| Package          | Path                   | Role                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tyrants.sim`    | `apps/desktop/sim/`    | Pure deterministic simulation (`caps: []`): exact IEEE-754 trig & Mulberry32 PRNG, all 16 data tables, classic (rules 1–4) & vast (rules 5) map generation, A* navigation & shared flow fields, combat, economy, villager auto-work (`steady`), all 19 computer AI modules, JSON saves (`v1`–`v5`), exact spectator `WorldCopy`, and FNV-1a canonical hashing.                                                          |
| `tyrants.net`    | `apps/desktop/net/`    | Wire-compatible multiplayer stack (`packages/net` & `packages/rooms` parity): relay/match JSON codecs, SHA-256 hash-lock seat proof chain, gzip+base64 state compression, room admission & rate-limit rules, live WebSocket client (`http.WsConn`), lockstep turn clock, host migration, desync repair, live spectator sync, and `MatchWorld` adapter for `tyrants.sim.World`.                                          |
| `tyrants.client` | `apps/desktop/client/` | The game, drawn with Metal on a Mac and with OpenGL on Windows and Linux, that looks like the one in the browser: the 3D models of `packages/models` become sprites, land, water and fog have the shaders of the web, and the panels, menus and dialogs are pages with the style sheets of `apps/web`, laid out and painted by a small engine of its own. Also sound, saved battles, watching and playing with friends. |
| `tyrants.cli`    | `apps/desktop/cli/`    | Cross-engine verification and live multiplayer interoperability runner.                                                                                                                                                                                                                                                                                                                                                 |

## Setup

Install the pinned Blood `0.0.23` compiler and standard library (reuses an existing local Blood `0.0.23` installation when present, or downloads SHA-256 verified release archives into gitignored `apps/desktop/.toolchain/`):

```sh
./apps/desktop/scripts/setup.sh
```

On Linux and Windows it needs Clang 19 or newer as well. On Windows run it in Git Bash, with LLVM and the C++ build tools of Visual Studio installed. The client also needs a few libraries there, which this script downloads and builds into `apps/desktop/client/native`:

```sh
./apps/desktop/scripts/native.sh
```

It builds SDL from source with CMake, on Windows with Ninja as well. `.github/workflows/desktop.yml` lists the packages that this takes on Linux.

Run any Blood command through the serialized wrapper (`apps/desktop/scripts/blood.sh` resolves `BLOOD_BIN` / `BLOOD_STD_STORE` and serializes store access):

```sh
./apps/desktop/scripts/blood.sh check
./apps/desktop/scripts/blood.sh lint
./apps/desktop/scripts/blood.sh test --release
```

## Build & Play

The client needs a Mac with Metal, or a computer whose graphics card knows OpenGL 3.3. It draws the models of `packages/models`, which this script writes to `apps/desktop/target/models.bin`. Run it once, and again when a model changes:

```sh
./apps/desktop/scripts/models.sh
```

Build the client and the verification CLI:

```sh
./apps/desktop/scripts/blood.sh build tyrants.client.main --release -o target/tyrants-client
./apps/desktop/scripts/blood.sh build tyrants.cli.main --release -o target/tyrants-cli
```

Start the game. `--help` lists all options:

```sh
./apps/desktop/target/tyrants-client
./apps/desktop/target/tyrants-client --load <file>  # a battle saved to a file, here or in the browser
./apps/desktop/target/tyrants-client --server http://localhost:5173 --host
```

Saved battles and settings are in `~/Library/Application Support/Age of Tyrants` on a Mac, `%APPDATA%\Age of Tyrants` on Windows and `~/.local/share/age-of-tyrants` on Linux, or in the folder that `--home` names.

### An app to open from the Finder

This makes `apps/desktop/target/Age of Tyrants.app`, with the models, pictures and sounds in it. It needs nothing of this folder, so it can go to Applications:

```sh
./apps/desktop/scripts/app.sh
```

It is for Macs with Apple silicon and macOS 15 or newer. Other Macs block it unless it is signed and Apple has checked it. `dmg.sh` does both and makes a disk image of it. It says at the top what it needs.

### The game for Windows and Linux

On one of them, this makes a `.zip` or `.tar.gz` in `apps/desktop/target` with everything in it. `try.sh` unpacks it, draws pictures with it, and plays a little in a window:

```sh
./apps/desktop/scripts/pack.sh
./apps/desktop/scripts/try.sh /tmp/shots
```

### A release

The number of the desktop version is in `apps/desktop/version`. Its releases have tags like `blood-v1.0.0`. The files for Windows and Linux come from the Desktop workflow, which keeps them with every run, and the one for the Mac from `dmg.sh`.

### Pictures without a window

`--picture` draws one picture and stops, always the same one for the same options. `--do` plays by hand first, through the same code as a real mouse and keyboard:

```sh
./apps/desktop/target/tyrants-client --picture setup.png --screen setup --scale 2
./apps/desktop/target/tyrants-client --picture town.png --load <file> --do 'key KeyH; key KeyQ; wait 2'
```

### Where things are

| Files in `client/src`                                             | Contents                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `app`                                                             | Start-up, the loop, and what the game asks the computer for           |
| `game`, `orders`, `input`, `hands`                                | The state, what the player does, and the mouse and keyboard           |
| `screens`, `saves`, `online`, `dialogs`, `hud`, `minimap`, `news` | What the pages say, in the words and markup of `apps/web`             |
| `page`, `layout`, `paint`                                         | Markup and style sheets, where everything goes, and how it is painted |
| `view`, `stages`, `gfx`, `camera`                                 | The battlefield, and the studio that turns models into sprites        |
| `show`, `scout`, `director`, `crane`                              | A battle that is watched                                              |
| `mac/`                                                            | The window, Metal, text and sound of a Mac                            |
| `pc/`                                                             | The same for Windows and Linux: SDL, OpenGL, HarfBuzz and miniaudio   |

## Cross-Engine Compatibility Verification

Verify bit-for-bit parity against the TypeScript simulation fixtures (`packages/sim/test/fixtures/`):

```sh
./apps/desktop/target/tyrants-cli verify-all packages/sim/test/fixtures
```

This checks:

- All **16/16** balance and data table hashes (`maps-and-tables.json`)
- All **110/110** classic (`land=1..4`) and vast (`land=5`) map hashes (`maps-and-tables.json`)
- Legacy JavaScript save loading and 3,000-tick progression (**7/7** hashes in `old-save-trace.json`)
- All **31/31** multi-thousand-tick battle recordings (**333,400 ticks**) in `battles.json`

Verify live WebSocket interoperability against `apps/server`:

```sh
PORT=5173 node apps/server/dist/main.js &
./apps/desktop/target/tyrants-cli net-smoke ws://127.0.0.1:5173 360
```

Verify Blood ↔ TypeScript save & `WorldCopy` round-trips:

```sh
./apps/desktop/target/tyrants-cli save-roundtrip packages/sim/test/fixtures/old-save.json /tmp/blood-save.json 100
./apps/desktop/target/tyrants-cli copy-roundtrip packages/sim/test/fixtures/old-save.json /tmp/blood-copy.json 100
```

### On every kind of computer

`.github/workflows/desktop.yml` does all of this on a Mac, Linux and Windows. It also makes the finished game on each and has it draw pictures. In the public repository it runs for every pull request and every push to `main`. In the private one it costs minutes, so there it only runs when someone puts the label `test desktop` on a pull request, or starts it by hand. To run it again, take the label off and put it back.

## Keeping up with the web version

Models, pictures, sounds and style sheets are the same files, so a change to them is in both. The rules, the online play and the pages are copies by hand. `ported.txt` has the state of each file they were copied from. When one changes, `pnpm test` and the CI fail and say which, and the website is not published:

```sh
pnpm ported
```

Make the same change in Blood and run the checks above. When there is nothing to change here, because it only concerns browsers for example, that is fine too. Then note the files as done, by name, and commit `ported.txt` with the rest:

```sh
node scripts/ported.ts packages/sim/src/combat.ts
```

A number that is different in battle also fails `verify-all`, once the recordings are new. For what a player sees, compare `--picture` with the page in a browser.

`pc/gfx.glsl` is `mac/gfx.metal` in another language, line by line. A change to one belongs in the other. The two draw the same pictures except for the edges of letters, which a Mac makes a little bolder.
