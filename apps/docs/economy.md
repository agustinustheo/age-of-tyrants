---
title: Economy
description: Resources, villagers who work by themselves, repeat training, the market and ages.
---

# Economy

A strong economy pays for a bigger army and earlier upgrades. Keep your Town Center training villagers, shorten walking trips with drop-off camps, and let the game's steady-work and repeat-training tools handle routine clicks.

![Villagers bringing home berries, grain, meat, fish, wood, gold and stone](../../docs/carrying.jpg)

## Starting stock

Choose your starting stock in the battle setup:

| Start                       |  Food |  Wood |  Gold | Stone | Starting age |
| --------------------------- | ----: | ----: | ----: | ----: | ------------ |
| Standard                    |   200 |   200 |   100 |   200 | Nesting Age  |
| High resources              | 1,000 | 1,000 |   600 |   500 | Nesting Age  |
| Tyrant Age, everything open | 6,000 | 6,000 | 5,000 | 4,000 | Tyrant Age   |

## Resources and gathering

Villagers carry **10** of a resource per trip; Fishing Boats carry **20**. Drop-off buildings take in what matches them: the Town Center takes all four, a Mill or Dock takes food, a Lumber Camp takes wood, and a Mining Camp takes gold and stone. When villagers finish building a camp or dock, they start gathering nearby automatically.

| Source                        | Resource | Amount per node | Base speed (per second) |
| ----------------------------- | -------- | --------------: | ----------------------: |
| Fishing Boat on fish          | Food     |             250 |                    0.70 |
| Hunting and herding (carcass) | Food     |      120 to 380 |                    0.68 |
| Tree                          | Wood     |             100 |                    0.60 |
| Farm                          | Food     |             175 |                    0.60 |
| Villager fishing from shore   | Food     |             250 |                    0.60 |
| Berry bush                    | Food     |             125 |                    0.58 |
| Gold vein                     | Gold     |             800 |                    0.55 |
| Stone vein                    | Stone    |             350 |                    0.54 |

- **Animals:** Protoceratops hold 120 Food (walk near them to claim them), Dryosaurus hold 160 Food (they flee when hunted) and Pachycephalosaurus hold 380 Food (they fight back). Wild Raptors have no food and attack anything that wanders close.
- **Fishing:** Villagers fish from the bank when a shoal is within reach. Fishing Boats (75 Wood at a Dock) gather faster and reach shoals out in deep water. Gillnets (+25%) and the Sapphire Armada bonus (+40%) speed up Fishing Boats.
- **Farms:** Cost 60 Wood, require a Mill, and support one villager each. When a farm runs dry, it reseeds itself automatically if you have the wood. Research Hadrosaur Collar (+75 food), Heavy Plough (+125 food and +10% farming speed) and Crop Rotation (+175 food) at the Mill.
- **Amber relics:** Shamans carry relics back to a Shrine. Each stored relic yields **0.75 Gold per second** (45 Gold a minute).

## Population

Standard battles have a population cap of **150**. Your Town Center supports 5, each House (25 Wood) supports 5, and each Castle (650 Stone) supports 20. Most units take 1 population; heavy unique beasts (Tyrant Rider, Bone Tyrant, River Reaper, Storm Quetzal) take 2, and the Siege Warden takes 3.

## The Market

Once you build a Market (175 Wood, Feather Age), you can buy or sell Food, Wood and Stone in lots of 100. Starting prices are 100 Gold for Food, 100 for Wood and 130 for Stone. Each purchase raises that price by 3 (up to 900); each sale lowers it by 3 (down to 20).

The base trading fee is **30%**. Researching **Coinage** lowers it by 15 percentage points. The Ivory Sultanate starts with a 10% fee (one third of normal). The fee never drops below 5%.

## Villagers without orders

Press `I`, click the button beside the minimap, or click a resource in the top bar to choose what idle villagers do by themselves.

| Choice   | Key | What free villagers do                                                                                  |
| -------- | --- | ------------------------------------------------------------------------------------------------------- |
| Balanced | `1` | Gather what your age and stock need most, and lay farms when other food runs out while leaving 150 Wood |
| Food     | `2` | Two of three gather food and lay farms when other food runs out (leaving 40 Wood); the rest balance     |
| Wood     | `3` | Two of three cut wood; the rest balance; no automatic farms                                             |
| Gold     | `4` | Two of three mine gold; the rest balance; no automatic farms                                            |
| Stone    | `5` | Two of three mine stone; the rest balance; no automatic farms                                           |
| Off      | `6` | Wait for your orders                                                                                    |

- Free villagers work near your drop-off buildings, stay away from visible enemies and spots where someone was recently hit, and help finish buildings you placed.
- Clicking a resource in the top bar sets it as first choice; clicking it again returns to **Balanced**.
- **Your word goes first.** Any villager you order keeps doing what you asked. A villager you move or stop stays put for 30 seconds before looking for work again.
- Idle Fishing Boats find safe shoals nearby as well.

## Repeat training and saving for the next age

Right-click a unit button (press `Alt` + its key on keyboard, or hold it on touch) to keep that building training that unit whenever you can pay and have population room. Repeat the action to turn it off.

- Each building repeats one unit type at a time.
- When several buildings wait for resources, the one that has waited longest goes first so cheap units do not starve expensive ones.
- **Saving for an age:** click the next age button at your Town Center before you can afford it. Repeat training then holds back the resources needed for that age, and auto-working villagers lean toward the missing resources. Click it again to stop saving.

## The four ages

Advancing opens new buildings, units and technologies. Each age requires two distinct finished buildings of the current age (walls, farms and Town Centers do not count; a House counts in Nesting Age only). In Fang Age, a single Castle counts by itself.

| Age         | Cost                 | Research time | Requirement                   | Key unlocks                                                                       |
| ----------- | -------------------- | ------------: | ----------------------------- | --------------------------------------------------------------------------------- |
| Nesting Age | Start                |          None | None                          | Town Center, Houses, Camps, Mill, Farms, Dock, Barracks, Palisades                |
| Feather Age | 500 Food             |          85 s | 2 Nesting buildings           | Archery Range, Raptor Pens, Aerie, Blacksmith, Market, Towers, Stone Walls, Gates |
| Fang Age    | 800 Food, 200 Gold   |         105 s | 2 Feather buildings           | Extra Town Centers, Castle, Siege Pens, Shrine, Scriptorium, unique unit          |
| Tyrant Age  | 1,000 Food, 800 Gold |         125 s | 2 Fang buildings, or 1 Castle | Powderback, Skybomber, Cannon Galleon, Wonder, unique tech, Elite unique unit     |

## Key economy upgrades

| Technology                                  | Building    | Age                     | Effect                                        |
| ------------------------------------------- | ----------- | ----------------------- | --------------------------------------------- |
| Hide Jerkins                                | Town Center | Nesting                 | Villagers +15 HP, +1 melee / +2 pierce armour |
| Pack Harness                                | Town Center | Feather                 | Villagers +10% speed, +30% carry              |
| Saurian Carts                               | Town Center | Fang                    | Villagers +10% speed, +50% carry              |
| Double-Bit Axe / Bow Saw / Raptor-Drawn Saw | Lumber Camp | Feather / Fang / Tyrant | Woodcutters +20% / +20% / +15% faster         |
| Gold Mining / Shaft Mining                  | Mining Camp | Feather / Fang          | Gold miners +15% / +15% faster                |
| Stone Mining                                | Mining Camp | Feather                 | Stone miners +15% faster                      |
| Gillnets                                    | Dock        | Feather                 | Fishing Boats +25% faster                     |

## Saved battles

Solo battles keep up to three rolling autosaves (a fresh slot every three minutes of play) and let you save as many named battles as you like from the Game menu. Any save can be downloaded as a file and opened again from **Saved battles**.
