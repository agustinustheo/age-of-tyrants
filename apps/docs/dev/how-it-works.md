---
title: How it works
description: Deterministic simulation, lockstep turns over the network and isometric sprites baked from 3D models.
---

# How it works

The whole codebase rests on three decisions: a deterministic simulation free of browser code, lockstep turns that send only orders over the wire, and flat isometric sprites rendered at load time from procedural 3D models.

## The deterministic simulation

All rules live in `packages/sim`, isolated from Three.js, audio and the DOM. The world steps at a fixed **20 ticks per second** (`DT = 1/20`).

Online players send only their orders and never the full state, so the same orders must produce the same battle to the last digit on every computer:

- All chance uses a seeded generator (`world.R`), never `Math.random()` or wall-clock dates.
- Trigonometry and distance helpers live in `exact.ts` so floating-point rounding stays identical across browsers and CPUs.
- Every order enters through `World.exec` as plain data and is validated there, since peer messages cannot be trusted.

## Turns between players

`packages/net` runs online matches in numbered turns of **4 simulation ticks** each:

1. Players send their orders to the host.
2. The host bundles everyone's orders into the next turn and broadcasts it so every browser applies them on the exact same tick.
3. Every **16 turns**, players report a world checksum. If anyone drifts, the host sends a compressed snapshot to bring them back in step.
4. Seat ownership uses a hash-chain lock (`proof.ts`) so a reconnecting player proves their seat without ever broadcasting their secret key.
5. Viewers never slow a match down. The host takes an exact copy of the world (`packages/sim/src/copy.ts`), compresses it and streams it in chunks so spectators catch up and run the same turns independently.

The servers (`apps/server` and `apps/cloudflare`) know no game rules. They enforce room limits (`packages/rooms`), serve static files and relay messages.

## Sprites made from 3D models

During a battle, the canvas draws flat isometric sprites from a fixed camera angle. The 3D models behind them live in `packages/models/src`:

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

When a unit or building is needed, `apps/web/src/view/sprites/` bakes its 3D model into an isometric sprite sheet. Each unit sheet captures **8 directions** with idle, walk (8 frames), attack (6 frames) and death (3 frames) poses, packing both ground shadow and team-colour mask into the alpha channel.

Most of the detail on the dinosaurs comes from painted 2D skins wrapped over simple meshes. To adjust a species' colours or markings, edit `base`, `belly`, `dark`, `pat` and `freq` where that species is defined in `packages/models/src/creatures/` or `units/`.

![The dinosaurs](../../../docs/dinosaurs.jpg)

![Everyone at the same scale](../../../docs/scale.jpg)

![The people](../../../docs/people.jpg)

![The model viewer](../../../docs/models.jpg)

Spin every 3D model up close in the [Model viewer](/models).
