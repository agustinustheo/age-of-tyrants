# Age of Tyrants

A 2.5D isometric real-time strategy game in the style of Age of Empires 2, with dinosaur cavalry, boats and flying units. It runs in the browser on Three.js, with no build step.

![A siege in the forest](docs/battle.jpg)

## Play

```sh
npm start        # needs Node 18+, nothing to install
```

Open http://localhost:5173. The page must come from a server, because browsers do not load JavaScript modules from `file://`. The fonts come from Google Fonts; offline, the game falls back to a system serif.

You play against 1 to 5 computer opponents. There is no online multiplayer.

## What is in it

- **Eight factions**, each with its own bonuses, building style, unique unit and unique technology.
- **Four ages**: Nesting, Feather, Fang, Tyrant. 22 building types and 84 technologies.
- **Land**: villagers, infantry, archers, raptor and Allosaurus cavalry, siege beasts, shamans.
- **Water**: fishing boats, transports, galleys, fire ships, cannon galleons, plesiosaur riders, and crocodile riders that fight on land and in water.
- **Air**: scouts, lancers and bombers that cross water, forest and walls. Only ranged units, towers, castles and other flyers can hit them.
- **Formations**: line, box, staggered, flank. **Stances**: aggressive, defensive, stand ground, no attack.
- **Five maps**: steppe, river, islands, desert, snowbound fjord. Each battle has a new layout.
- **Winning**: destroy every enemy, hold a Wonder for 200 seconds, or hold every amber relic for 200 seconds.
- Fog of war, garrisons, town bell, walls and gates, market, relics, conversion, control groups, order queues, saving, touch controls.

Press F1 in the game for the controls and F2 for the tech tree.

## The 3D models

The game draws flat, pre-rendered sprites from a fixed camera. The full 3D models they are rendered from are in the repository:

| File | Contents |
| --- | --- |
| `js/models.js` | Units, animals, trees, resources, missiles |
| `js/creatures.js` | The dinosaurs: body, head, colours and tack of each species |
| `js/skin.js` | Paints each dinosaur's 2D skin: markings, muscle shading, wrinkles, speckle |
| `js/sculpt.js` | Blends bones and muscles into one simple mesh |
| `js/livery.js` | Paints the shared 2D sheet people wear: faces, tunics, mail, plate, boots, shields |
| `js/people.js` | Soldiers, villagers and riders: simple bodies wrapped in that sheet |
| `js/buildings.js` | Buildings in eight faction styles |
| `js/geo.js` | The shapes, materials and animation they are built from |

To look at them, run `npm start` and open http://localhost:5173/models.html, or choose **Model viewer** on the title screen. **Villager for scale** stands a villager beside the bigger models.

The dinosaurs are simple shapes with a painted 2D skin wrapped around them; most of the depth is in the paint. To change a species' colours or markings, edit `base`, `belly`, `dark`, `pat` and `freq` where it is defined in `js/models.js` or `js/creatures.js`.

![The dinosaurs](docs/dinosaurs.jpg)

![Everyone at the same scale](docs/scale.jpg)

![The people](docs/people.jpg)

![The model viewer](docs/models.jpg)

## Code

| File | Contents |
| --- | --- |
| `js/data.js` | All balance: units, buildings, technologies, factions, difficulty |
| `js/sim.js` | The simulation, 20 steps a second, with no rendering in it |
| `js/ai.js` | The computer players, which use the same commands as a person |
| `js/path.js`, `js/map.js` | Pathfinding and map generation |
| `js/sprites.js` | Renders the models to 8-direction sprite sheets when they are first needed |
| `js/render.js` | Terrain, water, fog, sprite drawing, effects |
| `js/ui.js`, `js/main.js` | Panels, minimap, menus, input, saving |
| `js/audio.js` | Synthesised sound and music |
| `art/` | Paintings for the title and faction screens, made from `concept/` |
| `concept/` | The original full-size concept art, painted from the game's own units |
| `vendor/` | Three.js 0.187.0 |

`npm test` checks the special mechanics and the models, that no weapon, cape or shield passes through a body or a mount as it moves, and that everyone is the same size (`test/gear.mjs`), then plays a full computer battle on every map. `dev/sheet.html` stages units and buildings for a visual check, `dev/scale.html` lines units and buildings up at their true size, `dev/creatures.html` shows the dinosaurs side by side and `dev/frames.html` their sprite frames.
