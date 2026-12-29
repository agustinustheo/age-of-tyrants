# Age of Tyrants in Blood

A full, deterministic, wire-compatible implementation of **Age of Tyrants** in [Blood](https://github.com/anomalyco/blood) (`0.0.23`), covering the simulation, map generators, computer players, JSON save/copy formats, multiplayer lockstep & spectator protocol, room rules, verification CLI, and a playable native GPU client reusing `@tyrants/assets`.

## Workspace Layout

| Package          | Path            | Role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tyrants.sim`    | `blood/sim/`    | Pure deterministic simulation (`caps: []`): exact IEEE-754 trig & Mulberry32 PRNG, all 16 data tables, classic (rules 1–4) & vast (rules 5) map generation, A* navigation & shared flow fields, combat, economy, villager auto-work (`steady`), all 19 computer AI modules, JSON saves (`v1`–`v5`), exact spectator `WorldCopy`, and FNV-1a canonical hashing.                                                                                                                                                                                                                          |
| `tyrants.net`    | `blood/net/`    | Wire-compatible multiplayer stack (`packages/net` & `packages/rooms` parity): relay/match JSON codecs, SHA-256 hash-lock seat proof chain, gzip+base64 state compression, room admission & rate-limit rules, live WebSocket client (`http.WsConn`), lockstep turn clock, host migration, desync repair, live spectator sync, and `MatchWorld` adapter for `tyrants.sim.World`.                                                                                                                                                                                                          |
| `tyrants.client` | `blood/client/` | Playable native GPU desktop client (`pkg/ui` + `pkg/image`): decodes `@tyrants/assets` JPEG artwork and plays MP3 SFX/music (macOS `AVFoundation`/`AppKit` bridge with portable C stubs for Linux/Windows), painterly domain-warped terrain + water/foam + feathered Fog of War + 2×-supersampled Z-buffered 3D sprite baker/atlas across all 8 faction styles, minimap, interactive medieval HUD, screens & dialogs (Title, Skirmish/Watch Setup, Saves, Online Rooms/Lobby, Tech Tree, Guide, End Screen), read-only Watch Mode camera director, and `--headless-render` PNG capture. |
| `tyrants.cli`    | `blood/cli/`    | Cross-engine verification and live multiplayer interoperability runner.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Setup

Install the pinned Blood `0.0.23` compiler and standard library (reuses an existing local Blood `0.0.23` installation when present, or downloads SHA-256 verified release archives into gitignored `blood/.toolchain/`):

```sh
./blood/scripts/setup.sh
```

Run any Blood command through the serialized wrapper (`blood/scripts/blood.sh` resolves `BLOOD_BIN` / `BLOOD_STD_STORE` and serializes store access):

```sh
./blood/scripts/blood.sh check
./blood/scripts/blood.sh lint
./blood/scripts/blood.sh test --release
```

## Build & Play

Build the native GPU client and verification CLI:

```sh
./blood/scripts/blood.sh build tyrants.client.main --release -o target/tyrants-client
./blood/scripts/blood.sh build tyrants.cli.main --release -o target/tyrants-cli
```

Launch the playable native client from the repository root:

```sh
./blood/target/tyrants-client                # Title screen (1280x800 native GPU window)
./blood/target/tyrants-client --skirmish     # Jump straight into a Skirmish battle
./blood/target/tyrants-client --watch        # Jump straight into Watch Mode
./blood/target/tyrants-client --load <file>  # Load a JSON save (compatible with the web client)
./blood/target/tyrants-client --server http://localhost:5173 --host
./blood/target/tyrants-client --headless-render battle blood/target/shot.png
```

## Cross-Engine Compatibility Verification

Verify bit-for-bit parity against the TypeScript simulation fixtures (`packages/sim/test/fixtures/`):

```sh
./blood/target/tyrants-cli verify-all packages/sim/test/fixtures
```

This checks:

- All **16/16** balance and data table hashes (`maps-and-tables.json`)
- All **110/110** classic (`land=1..4`) and vast (`land=5`) map hashes (`maps-and-tables.json`)
- Legacy JavaScript save loading and 3,000-tick progression (**7/7** hashes in `old-save-trace.json`)
- All **31/31** multi-thousand-tick battle recordings (**333,400 ticks**) in `battles.json`

Verify live WebSocket interoperability against `apps/server`:

```sh
PORT=5173 node apps/server/dist/main.js &
./blood/target/tyrants-cli net-smoke ws://127.0.0.1:5173 360
```

Verify Blood ↔ TypeScript save & `WorldCopy` round-trips:

```sh
./blood/target/tyrants-cli save-roundtrip packages/sim/test/fixtures/old-save.json /tmp/blood-save.json 100
./blood/target/tyrants-cli copy-roundtrip packages/sim/test/fixtures/old-save.json /tmp/blood-copy.json 100
```
