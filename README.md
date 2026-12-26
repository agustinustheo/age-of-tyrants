<div align="center">

<a href="https://age-of-tyrants.agustinustheoo.workers.dev"><img src="apps/web/public/icon.svg" alt="Age of Tyrants" width="120"></a>

# Age of Tyrants

A civilisation-building real-time strategy game in the browser: run an economy through four ages and command dinosaur armies. Eight kingdoms each fight differently, backing the ground war with warships and flyers.

[![CI](https://github.com/agustinustheo/age-of-tyrants/actions/workflows/ci.yml/badge.svg)](https://github.com/agustinustheo/age-of-tyrants/actions/workflows/ci.yml)
[![Play](https://img.shields.io/badge/play-in_the_browser-a62b1f)](https://age-of-tyrants.agustinustheoo.workers.dev)
[![Guide](https://img.shields.io/badge/guide-read-c9a227)](https://help-age-of-tyrants.agustinustheoo.workers.dev)
[![Code: AGPL-3.0](https://img.shields.io/badge/code-AGPL--3.0-3d6b8f)](LICENSE)
[![Art: CC BY-SA 4.0](https://img.shields.io/badge/art-CC_BY--SA_4.0-3d6b8f)](packages/assets/LICENSE)

**[Play in the browser](https://age-of-tyrants.agustinustheoo.workers.dev)** · **[Read the guide](https://help-age-of-tyrants.agustinustheoo.workers.dev)**

[![Watch the trailer: one minute, with sound](docs/trailer.jpg)](https://help-age-of-tyrants.agustinustheoo.workers.dev/trailer)

</div>

<table>
  <tr>
    <td width="50%"><a href="https://help-age-of-tyrants.agustinustheoo.workers.dev/start"><img src="docs/town.jpg" alt="A town on the islands, with the controls"></a><br>Raise a town</td>
    <td width="50%"><a href="https://help-age-of-tyrants.agustinustheoo.workers.dev/combat"><img src="docs/sea.jpg" alt="Ships, crocodile riders and flyers fight in a strait"></a><br>Fight at sea</td>
  </tr>
  <tr>
    <td width="50%"><a href="https://help-age-of-tyrants.agustinustheoo.workers.dev/combat"><img src="docs/snow.jpg" alt="Archers and a crocodile rider at the walls of a castle in the snow"></a><br>Hold the castle</td>
    <td width="50%"><a href="https://help-age-of-tyrants.agustinustheoo.workers.dev/computers"><img src="docs/allies.jpg" alt="Two allied fleets sail up to a town while its army waits on the shore"></a><br>Allies strike together</td>
  </tr>
</table>

## Rule the Four Ages

Begin in the Nesting Age with four villagers at your Town Center and a raptor scout. Herd Protoceratops for food and fell timber for palisades. Launch Galleys and Pteranodon scouts in the Feather Age. By the Fang and Tyrant Ages, Triceratops batter stone gates and War Galleys contest the straits. Overhead, Quetzalcoatlus bombers drop black powder on rival roofs.

Choose one of eight kingdoms with distinct perks and Castle champions, including armoured Iron Dominion knights on tyrannosaurs and the Ivory Sultanate's Brachiosaurus fortress. Win by conquest, or by holding a Wonder or every amber relic in your Shrines.

Play free in the browser with no install and no account. Face computer kingdoms alone on a fresh map, or share a room of up to six with friends. Watch computer empires or friends fight.

Read the full guide at [help-age-of-tyrants.agustinustheoo.workers.dev](https://help-age-of-tyrants.agustinustheoo.workers.dev): [Your first battle](https://help-age-of-tyrants.agustinustheoo.workers.dev/start), [Factions](https://help-age-of-tyrants.agustinustheoo.workers.dev/factions), [Combat](https://help-age-of-tyrants.agustinustheoo.workers.dev/combat), [The numbers](https://help-age-of-tyrants.agustinustheoo.workers.dev/numbers/) and the [3D model viewer](https://help-age-of-tyrants.agustinustheoo.workers.dev/models).

## Run it yourself

Requires [Node](https://nodejs.org) 22.18+ and [pnpm](https://pnpm.io) 10.

```sh
pnpm install
pnpm start       # builds and serves at http://localhost:5173
```

Use `pnpm host` for your local network or `pnpm dev` for hot reload. For architecture, hosting on Cloudflare and telemetry, see the [developer docs](https://help-age-of-tyrants.agustinustheoo.workers.dev/dev/) and [AGENTS.md](AGENTS.md).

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
