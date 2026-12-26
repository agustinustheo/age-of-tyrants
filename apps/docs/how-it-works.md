---
title: How it works
description: How Age of Tyrants stays deterministic across computers, syncs online turns and turns 3D models into isometric sprites.
---

# How it works

Three design choices shape the whole codebase: a deterministic simulation with no browser dependencies, turn-based lockstep networking where only orders cross the wire, and flat isometric sprites rendered at load time from procedural 3D models.

## The deterministic simulation

All game rules live in `packages/sim`, separate from Three.js, audio and the browser. The simulation steps at a fixed **20 ticks per second** (`DT = 1/20`).

Because online players send only their orders and never the full game state, the same sequence of orders must produce the exact same battle on every machine:

- All randomness comes from a seeded generator (`world.R`), never `Math.random()` or system clocks.
- Trigonometry and distance helpers live in `exact.ts` so floating-point rounding cannot diverge across browsers or CPUs.
- Every player order enters through `World.exec` as plain data and is validated there, since network orders come from untrusted peers.

## Turns between players

`packages/net` coordinates online matches in numbered turns of **4 simulation ticks** each.

1. Players send their orders to the host.
2. The host bundles everyone's orders into the next numbered turn and broadcasts it. Every browser applies the orders on the exact same tick.
3. Every **16 turns**, players report a checksum of their world state. If anyone drifts out of step, the host sends a compressed snapshot to bring them back in sync.
4. Seat ownership uses a hash-chain lock (`proof.ts`) so a reconnecting player proves who they are without ever broadcasting their secret key to the room.
5. Viewers never slow down the match. The host takes an exact copy of the world (`packages/sim/src/copy.ts`), compresses it, and streams it in small pieces so spectators catch up and run the same turns independently.

The servers (`apps/server` and `apps/cloudflare`) know nothing about game rules. They only enforce room limits (`packages/rooms`), serve static files and relay messages.

## Sprites made from 3D models

At runtime the battlefield draws flat, pre-rendered isometric sprites from a fixed camera, similar to late-1990s strategy games. The full 3D models live in `packages/models/src`:

| Folder or file          | Contents                                                                   |
| ----------------------- | -------------------------------------------------------------------------- |
| `units/`                | Every unit and animal: soldiers, riders, flyers, ships and carried loads   |
| `creatures/`            | Dinosaur species: body, head, limbs and colours                            |
| `people/`               | Soldiers, villagers and riders: simple bodies wrapped in a painted texture |
| `buildings/`            | Buildings in all eight faction styles                                      |
| `nature.ts`, `shots.ts` | Trees, rocks, berry bushes, fish shoals and projectiles                    |
| `paint/`                | Procedural 2D skin painting for dinosaurs, faces, mail, plate and shields  |
| `sculpt/`               | Blends bones and muscles into one clean mesh                               |
| `shape/`, `material/`   | Shared geometry helpers, materials and animations                          |

When a unit or building is needed, `apps/web/src/view/sprites/` renders its 3D model into an isometric sprite sheet. Each unit sheet captures **8 directions** with idle, walk (8 frames), attack (6 frames) and death (3 frames) poses, encoding the ground shadow and team-colour mask right into the alpha channel.

Most of the visual detail on the dinosaurs comes from their painted 2D skins wrapped over simple geometry. To adjust a species' colours or markings, edit `base`, `belly`, `dark`, `pat` and `freq` where that species is defined in `packages/models/src/creatures/` or `units/`.

![The dinosaurs](../../docs/dinosaurs.jpg)

![Everyone at the same scale](../../docs/scale.jpg)

![The people](../../docs/people.jpg)

![The model viewer](../../docs/models.jpg)

You can inspect every 3D model up close in the [Model viewer](./models.md).
