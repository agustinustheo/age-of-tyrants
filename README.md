# Age of Tyrants

[![CI](https://github.com/agustinustheo/age-of-tyrants/actions/workflows/ci.yml/badge.svg)](https://github.com/agustinustheo/age-of-tyrants/actions/workflows/ci.yml)
[![Play](https://img.shields.io/badge/play-in_the_browser-a62b1f)](https://age-of-tyrants.agustinustheoo.workers.dev)
[![Docs](https://img.shields.io/badge/docs-read-c9a227)](https://help-age-of-tyrants.agustinustheoo.workers.dev)
[![Code: AGPL-3.0](https://img.shields.io/badge/code-AGPL--3.0-3d6b8f)](LICENSE)
[![Art: CC BY-SA 4.0](https://img.shields.io/badge/art-CC_BY--SA_4.0-3d6b8f)](packages/assets/LICENSE)

A 2.5D isometric real-time strategy game in the style of Age of Empires 2, with dinosaur cavalry, boats and flying units. It runs in the browser on Three.js and is written in TypeScript.

**[Play in the browser](https://age-of-tyrants.agustinustheoo.workers.dev)** · **[Read the docs](https://help-age-of-tyrants.agustinustheoo.workers.dev)**

[![Watch the trailer: one minute, with sound](docs/trailer.jpg)](https://help-age-of-tyrants.agustinustheoo.workers.dev/trailer)

<table>
  <tr>
    <td width="50%"><img src="docs/town.jpg" alt="A town on the islands, with the controls"><br>Raise a town</td>
    <td width="50%"><img src="docs/sea.jpg" alt="Ships, crocodile riders and flyers fight in a strait"><br>Fight at sea</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/snow.jpg" alt="Archers and a crocodile rider at the walls of a castle in the snow"><br>Hold the castle</td>
    <td width="50%"><img src="docs/allies.jpg" alt="Two allied fleets sail up to a town while its army waits on the shore"><br>Allies strike together</td>
  </tr>
</table>

## What is in it

- **Play solo, with friends, or watch.** Fight 1 to 5 computer opponents, open a room for up to 6 players with a link or a five-letter code, or let 2 to 6 computers fight while an automatic camera follows the battle.
- **Eight factions and four ages.** Advance from Nesting to Feather, Fang and Tyrant Age across 22 building types and 84 technologies. Each faction has its own bonuses, architecture, unique unit and unique technology.
- **Land, water and air.** Command villagers, infantry, archers, raptor and Allosaurus cavalry, siege beasts, shamans, warships, amphibious crocodile riders and flying scouts, lancers and bombers.
- **Five maps in three sizes.** Golden Steppe, The Long River, Shattered Isles, Dune Sea and Frostfjord. Every battle draws a new map; win by defeating every enemy, holding a Wonder for 200 seconds, or holding every amber relic for 200 seconds.
- **Less busywork.** Villagers without orders find safe work nearby and finish buildings you start. Right-click any unit button to keep training it while you have resources and room, and click the next age early to save for it.
- **Fair computer players.** Up to Warlord they get no extra resources or speed, and they are limited to so many actions per minute. Allies coordinate attacks and answer calls for help (`N`).

## Run it yourself

You need [Node](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io) 10.

```sh
pnpm install     # once
pnpm start       # builds the game and serves it at http://localhost:5173
```

Run `pnpm host` to open it to everyone on your local network, or set `PORT` to use another port. Run `pnpm dev` for live updates while editing code.

`apps/web/dist` is a static folder that runs on any file server without a backend. Only playing with friends needs a server; see [docs/hosting.md](docs/hosting.md) to deploy one on Cloudflare for free, Railway or Docker.

## Documentation

The full guide lives at [help-age-of-tyrants.agustinustheoo.workers.dev](https://help-age-of-tyrants.agustinustheoo.workers.dev):

- **Playing:** [Your first battle](apps/docs/start.md), [Controls](apps/docs/controls.md), [Economy](apps/docs/economy.md), [Combat](apps/docs/combat.md), [Factions](apps/docs/factions.md), [Maps](apps/docs/maps.md) and [Computer players](apps/docs/computers.md).
- **Together:** [Play with friends](apps/docs/friends.md) and [Watch a battle](apps/docs/watch.md).
- **Building:** [Develop](apps/docs/develop.md), [How it works](apps/docs/how-it-works.md), [Hosting](docs/hosting.md), [Telemetry](docs/telemetry.md) and [AGENTS.md](AGENTS.md).

## Inspiration

This game began with three posts by [The Mage Page](https://www.instagram.com/the_mage_page_/): [one about dinosaur factions](https://www.instagram.com/p/DhN5P_elpYV/), and two about dinosaur units ([first](https://www.instagram.com/p/Df7zd1-C0rK/), [second](https://www.instagram.com/p/Dg82aF0jeSb/)). The names of the eight factions and a few units come from there. The game, its 3D models and its paintings were made for this project.

If you like the idea, please support The Mage Page: [visit the page and follow it](https://www.instagram.com/the_mage_page_/).

Age of Tyrants is an independent project by a third party. It is not associated with The Mage Page, and not made or endorsed by it.

## Licence

- **The code** is free software under the [GNU Affero General Public License, version 3](LICENSE). You may play it, change it, share it and host it. If you share a changed version, or let people play one over a network, you must offer them its source code under the same licence.
- **The pictures** in `packages/assets/art`, `packages/assets/concept` and `docs` are under [Creative Commons Attribution-ShareAlike 4.0](packages/assets/LICENSE). Credit "Age of Tyrants" when you use them.
- **The sounds** in `packages/assets/audio` are in the public domain (CC0): see [CREDITS.md](packages/assets/audio/CREDITS.md).
- **The name** "Age of Tyrants" is not part of these licences. Give a changed version another name.

Three.js and Sentry's error-reporting code are under the MIT licence, and the fonts are under the SIL Open Font License.
