# Age of Tyrants

A 2.5D isometric real-time strategy game in the style of Age of Empires 2, with dinosaur cavalry, boats and flying units. It runs in the browser on Three.js and is written in TypeScript.

<a href="docs/trailer.mp4?raw=true"><img src="docs/trailer.webp" width="100%" alt="Moments from the trailer: a raptor charge, a battle at sea, an army on the march, bombers over a town and a falling castle"></a>

**[Get the whole trailer](docs/trailer.mp4?raw=true)** (one minute, with sound). [apps/video](apps/video/README.md) has the scripts that make it from the game.

<table>
  <tr>
    <td width="50%"><img src="docs/town.jpg" alt="A town on the islands, with the controls"><br>Raise a town</td>
    <td width="50%"><img src="docs/allies.jpg" alt="Two allied fleets sail up to a town while its army waits on the shore"><br>Allies strike together</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/sea.jpg" alt="Ships, crocodile riders and flyers fight in a strait"><br>Fight at sea</td>
    <td width="50%"><img src="docs/snow.jpg" alt="Archers and a crocodile rider at the walls of a castle in the snow"><br>Hold the castle</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/desert.jpg" alt="Riders and a flyer break into a desert town"><br>Storm a town</td>
    <td width="50%"><img src="docs/watch.jpg" alt="A battle between four computer players, with their scores"><br>Or sit back and watch</td>
  </tr>
</table>

## Play

You need [Node](https://nodejs.org) 22.18 or newer and [pnpm](https://pnpm.io) 10.

```sh
pnpm install     # once
pnpm start       # builds the game and serves it
```

Open http://localhost:5173. Set `PORT` to use another port. The fonts come from Google Fonts; offline, the game falls back to a system serif.

You play against 1 to 5 computer opponents, or with friends. With two or more it is everyone for themselves, or even teams. When the teams cannot be even, yours has one more.

| Level   | How it plays                                                                                 | Clicks a minute, at most |
| ------- | -------------------------------------------------------------------------------------------- | -----------------------: |
| Squire  | Slow and peaceful. It gathers less than you do                                               |                       18 |
| Knight  | By the same rules as you, at an easy pace. An even fight for a normal player                 |                       21 |
| Warlord | By the same rules as you, faster and with better decisions                                   |                       40 |
| Tyrant  | Gathers, trains and researches 40% faster than you, starts richer, and has the fastest hands |                      120 |

A computer player has hands like a person: sending a group or placing a building takes it two clicks, training one. It needs a moment to notice an attack, and does one thing at a time.

Computers on the same side fight together. They agree on one enemy, gather on two sides of the town and strike in the same moment, or one draws the defenders away while the other attacks. When one of them is in danger, the others send soldiers. A person is an ally like any other: attack a town, and your computer allies come along. Squire seldom thinks of this, Knight now and then, Warlord often and Tyrant nearly always.

You can also let 2 to 6 computer players fight and watch: choose **New battle**, then **Watch**. The camera finds the action by itself. H hides everything but the battle, which is good for recording the screen, also in a tall window. The number keys follow one player, Space goes back to the director, and F1 lists the rest.

## Playing with friends

```sh
pnpm host        # builds the game and prints the addresses other people can open
```

One person runs that and shares an address with everyone on the same network. To play over the internet, put the server where everybody can reach it, for example on Cloudflare for free: [docs/hosting.md](docs/hosting.md) has the steps. Everyone has to use the same server, because a room exists only where it was opened. Then choose **Play with friends** on the title screen:

1. One player chooses **Open a new battle** and gets a link to send, and a five-letter code to read out.
2. The others open the link or type the code. A battle has up to six seats, for people and computers in any mix, with teams.
3. The host starts the battle when everybody is ready.

During a battle anyone can pause, and only the host sets the speed. A player who drops out, reloads or closes the page can come back to the same town. Until then the others play on, and after 20 seconds a computer looks after it. If the host leaves, the next player takes over.

The same link lets others watch, on a phone too. When the seats are taken or the battle has begun, it opens the battle as it is at that moment, and the camera finds the action by itself. While there is a free seat, **Only watch** in the room does the same. Up to six people can watch, and the players see who they are.

The game also plays inside a claude.ai artifact that has the `room` capability. There it needs no server, but only signed-in people from the owner's organization and invited guests can join each other.

## What is in it

- **Eight factions**, each with its own bonuses, building style, unique unit and unique technology.
- **Four ages**: Nesting, Feather, Fang, Tyrant. 22 building types and 84 technologies.
- **Land**: villagers, infantry, archers, raptor and Allosaurus cavalry, siege beasts, shamans.
- **Water**: villagers that fish from the shore, fishing boats, transports, galleys, fire ships, cannon galleons, plesiosaur riders, and crocodile riders that fight on land and in water. Galleys beat fire ships, fire ships beat plesiosaurs, and plesiosaurs beat galleys. Computer players scout the sea, keep their fleet together, guard their boats and clear the way before their soldiers land.
- **Air**: scouts, lancers and bombers that cross water, forest and walls. Only ranged units, towers, castles and other flyers can hit them.
- **Formations**: line, box, spread (against bombs), flank. A group lines up on its first steps and keeps its shape on the way. **Stances**: aggressive, defensive, stand ground, no attack.
- **Five maps**: steppe, river, islands, desert, snowbound fjord. Each battle has a new land, in one of three sizes, and on the two larger ones no two look alike.
- **Winning**: destroy every enemy, hold a Wonder for 200 seconds, or hold every amber relic for 200 seconds.
- **Allies**: whoever is attacked can call for help (N), once every 40 seconds. Computer allies send some of their soldiers at once, and other players see where it is. Without a call they come later and with fewer, and only when the town is really in danger.
- Fog of war, garrisons, town bell, walls and gates, market, relics, conversion, control groups, order queues, touch controls.
- **Saved battles**: as many as you like, with names, beside autosaves of the last few minutes. Any of them can go to a file and come back from one.

![Twelve lands each of the river, fjord, steppe and desert maps](docs/lands.jpg)

**Villagers without orders find work by themselves.** The button on the map (or I) chooses what comes first: Balanced, Food, Wood, Gold, Stone, or Off. They gather close to home, stay away from enemies, help to finish what you began to build, and lay out farms when no other food is left. An order from you always goes first, and whoever you stop or send somewhere stays there for half a minute. A click on a resource in the top bar changes the choice too.

**Buildings can keep training.** Right-click a unit's button, or hold it on a phone, and the building orders the next one whenever you can pay and have room. The same again stops it. Click the next age before you can pay for it, and repeat training leaves its price alone.

Press F1 in the game for the controls, F2 for the tech tree and F8 to report a bug. W A S D or the arrows scroll the map and the mouse wheel zooms. The other keys follow the defaults of Age of Empires II: Definitive Edition: double-click takes all of a kind on screen, another click at the same spot takes what stands behind, Ctrl + a letter goes to a building, Ctrl + Shift + the letter selects every one of them. Units enter a town center, tower or castle only by the Garrison button (T), Alt + right-click or the town bell.

## The 3D models

The game draws flat, pre-rendered sprites from a fixed camera. The full 3D models they are rendered from are in the repository:

| Folder in `packages/models/src` | Contents                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------- |
| `units/`                        | Every unit and animal: soldiers, riders, flyers, ships, and what they carry        |
| `creatures/`                    | The dinosaurs: body, head, colours and limbs of each species                       |
| `people/`                       | Soldiers, villagers and riders: simple bodies wrapped in a painted sheet           |
| `buildings/`                    | Buildings in eight faction styles                                                  |
| `nature.ts`, `shots.ts`         | Trees, rocks and other things on the ground, and missiles                          |
| `paint/`                        | Paints the skin of each dinosaur, and the faces, mail, plate and shields of people |
| `sculpt/`                       | Blends bones and muscles into one simple mesh                                      |
| `shape/`, `material/`           | The shapes, materials and animation everything is built from                       |

To look at them, run `pnpm start` and open http://localhost:5173/models.html, or choose **Model viewer** on the title screen. Public websites are built with `VITE_MODEL_VIEWER=off` and do not have it. **Villager for scale** stands a villager beside the bigger models.

The dinosaurs are simple shapes with a painted 2D skin wrapped around them; most of the depth is in the paint. To change a species' colours or markings, edit `base`, `belly`, `dark`, `pat` and `freq` where it is defined in `units/` or `creatures/`.

![The dinosaurs](docs/dinosaurs.jpg)

![Everyone at the same scale](docs/scale.jpg)

![The people](docs/people.jpg)

![Villagers bringing home berries, grain, meat, fish, wood, gold and stone](docs/carrying.jpg)

![The model viewer](docs/models.jpg)

## Code

This is a pnpm workspace. Turborepo runs its scripts, Vite builds it and Vitest tests it.

| Folder               | Contents                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`           | The game in the browser: drawing, panels, mouse and keyboard, menus, sound, saved battles. Also the model viewer                                                             |
| `apps/server`        | The server: hands out the built game and passes messages between players                                                                                                     |
| `apps/cloudflare`    | The same server for Cloudflare                                                                                                                                               |
| `packages/sim`       | The rules: units, buildings, technologies, maps, pathfinding and computer players, 20 steps a second, with no drawing in it                                                  |
| `packages/net`       | A battle between players: gathers everyone's orders into numbered turns that all of them play on the same tick, compares results and repairs faults                          |
| `packages/rooms`     | What both servers have in common: who gets into a room, and the limits                                                                                                       |
| `packages/models`    | The 3D models                                                                                                                                                                |
| `packages/assets`    | Pictures and sounds. `art/` was made from the full-size paintings in `concept/`. The recordings are in the public domain: see [CREDITS.md](packages/assets/audio/CREDITS.md) |
| `packages/telemetry` | Error reports, bug reports and play statistics. A build without keys sends nothing: see [docs/telemetry.md](docs/telemetry.md)                                               |
| `docs`, `scripts`    | Pictures for this page, and tools                                                                                                                                            |

| Command           | What it does                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`        | Runs the game with live updates, and the server for playing with friends beside it, on ports 5173 and 5174              |
| `pnpm build`      | Builds the game into `apps/web/dist` and the server into `apps/server/dist`                                             |
| `pnpm start`      | Builds, and serves the game to this computer                                                                            |
| `pnpm host`       | The same, for everyone on the network                                                                                   |
| `pnpm cloudflare` | Builds, and puts the game on Cloudflare: see [docs/hosting.md](docs/hosting.md)                                         |
| `pnpm test`       | Runs all tests                                                                                                          |
| `pnpm typecheck`  | Checks the types                                                                                                        |
| `pnpm lint`       | Looks for mistakes                                                                                                      |
| `pnpm format`     | Formats every file                                                                                                      |
| `pnpm pace`       | Shows how fast computer players grow                                                                                    |
| `pnpm person`     | Lets a scripted person of normal pace play against a computer, with and without the tools that work for them            |
| `pnpm battles`    | Lets computer players fight whole battles and prints how each one went, for any maps, sizes and levels                  |
| `pnpm levels`     | Lets two levels, or a level and the scripted person, meet many times, and prints who wins and how many orders they give |
| `pnpm everyone`   | Puts the scripted person among several computers and prints whom they attack, and when                                  |
| `pnpm calls`      | Plays battles with and without calls to an ally, and prints what the calls were worth                                   |
| `pnpm teams`      | Lets sides of computers meet, and prints how often each faction and pair wins and how much allies do together           |

`apps/web/dist` works on any plain file server, at any path. Only playing with friends needs a server. The one in `apps/server` is one file without dependencies: after a build, `PORT=8080 node apps/server/dist/main.js --host` runs it.

Only orders travel between players, never the state of the battle, so everything in `packages/sim` must give the same result on every computer. Every order goes through `World.exec` as plain data and is checked there, because it may come from someone else's computer.

The tests compare 31 whole battles, 110 maps and all 283 models with recordings of how they were. They also check the special mechanics, battles between several players with lag and lost messages, both servers, that no weapon, cape or shield passes through a body or a mount as it moves, and that everyone is the same size.

Some pages stage things for a visual check: `dev/sheet.html` shows units and buildings in the game, `dev/scale.html` lines them up at their true size, `dev/creatures.html` shows the dinosaurs side by side, `dev/frames.html` their sprite frames and `dev/people.html` men and women at every work.

[AGENTS.md](AGENTS.md) has the rules for changing the code.

## Licence

- **The code** is free software under the [GNU Affero General Public License, version 3](LICENSE). You may play it, change it, share it and host it. If you share a changed version, or let people play one over a network, you must offer them its source code under the same licence.
- **The pictures** in `packages/assets/art`, `packages/assets/concept` and `docs` are under [Creative Commons Attribution-ShareAlike 4.0](packages/assets/LICENSE). Credit "Age of Tyrants" when you use them.
- **The sounds** in `packages/assets/audio` are in the public domain (CC0).
- **The name** "Age of Tyrants" is not part of these licences. Give a changed version another name.

Three.js and Sentry's code for error reports are under the MIT licence, and the fonts are under the SIL Open Font License.
