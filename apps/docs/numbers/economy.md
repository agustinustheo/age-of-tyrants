---
title: Economy and ages
description: Starting stocks, gathering speeds, market prices, population limits, ages and economy upgrades.
---

# Economy and ages

## Starting stock

Every battle starts with 1 Town Center, 4 Villagers, 1 Flanker and 4 tame Protoceratops.

| Start                       |  Food |  Wood |  Gold | Stone | Starting age |
| --------------------------- | ----: | ----: | ----: | ----: | ------------ |
| Standard                    |   200 |   200 |   100 |   200 | Nesting Age  |
| High resources              | 1,000 | 1,000 |   600 |   500 | Nesting Age  |
| Tyrant Age, everything open | 6,000 | 6,000 | 5,000 | 4,000 | Tyrant Age   |

## Gathering rates and nodes

Villagers carry **10** per trip; Fishing Boats carry **20**. Drop-off buildings take in: Town Center all four resources, Mill and Dock food, Lumber Camp wood, Mining Camp gold and stone. Farms require a Mill, support one villager each and reseed automatically while you have wood. Solo battles keep three rolling autosaves (one every three minutes) alongside named saves.

| Source                        | Resource | Amount per node | Base speed (per s) |
| ----------------------------- | -------- | --------------: | -----------------: |
| Fishing Boat on fish          | Food     |             250 |               0.70 |
| Hunting and herding (carcass) | Food     |      120 to 380 |               0.68 |
| Tree                          | Wood     |             100 |               0.60 |
| Farm                          | Food     |             175 |               0.60 |
| Villager fishing from shore   | Food     |             250 |               0.60 |
| Berry bush                    | Food     |             125 |               0.58 |
| Gold vein                     | Gold     |             800 |               0.55 |
| Stone vein                    | Stone    |             350 |               0.54 |

### Animals and relics

| Entity             | Food |  HP | Attack | Behaviour                           |
| ------------------ | ---: | --: | -----: | ----------------------------------- |
| Protoceratops      |  120 |   8 |      0 | Tame; walk near to claim            |
| Dryosaurus         |  160 |   6 |      0 | Bolts when hunted                   |
| Pachycephalosaurus |  380 |  75 |      7 | Fights back; nearby herd helps      |
| Wild Raptor        |    0 |  28 |      4 | Attacks anything that walks close   |
| Amber relic        |    0 |   0 |      0 | 0.75 Gold/s (45 Gold/min) in Shrine |

## Population

| Rule                         | Value                                                      |
| ---------------------------- | ---------------------------------------------------------- |
| New battle cap               | 150                                                        |
| Town Center / House / Castle | 5 / 5 / 20                                                 |
| Standard unit                | 1                                                          |
| Heavy unique beasts          | 2 (Tyrant Rider, Bone Tyrant, River Reaper, Storm Quetzal) |
| Siege Warden                 | 3                                                          |
| Risen Bone                   | 0 (max 25 active at once)                                  |

## Market

| Rule                           | Value                                                            |
| ------------------------------ | ---------------------------------------------------------------- |
| Lot size                       | 100                                                              |
| Starting base prices (per 100) | 100 Gold (Food), 100 (Wood), 130 (Stone), before the trading fee |
| Example at start (30% fee)     | 100 Food costs 130 Gold to buy and brings 70 Gold when sold      |
| Price step                     | +3 on buy (max 900), -3 on sell (min 20)                         |
| Base trading fee               | 30%                                                              |
| Coinage                        | -15 percentage points                                            |
| Ivory Sultanate                | Starts at 10% (drops to 5% with Coinage)                         |
| Minimum fee                    | 5%                                                               |

## Villagers without orders

Manual move or stop orders pause auto-work on that villager for **30 seconds**; after that, the villager takes work within **7 tiles** of that spot first and stays with it for about **3 minutes**. When no trees, gold or stone lie within **15 tiles** of a drop-off, idle villagers walk up to **30 tiles** to gather them.

| Mode     | Key | Share on chosen | Auto-farms (wood kept in reserve) |
| -------- | --- | --------------- | --------------------------------- |
| Balanced | `1` | Needs by age    | Yes (leaves 150 Wood)             |
| Food     | `2` | 65%             | Yes (leaves 40 Wood)              |
| Wood     | `3` | 65%             | No                                |
| Gold     | `4` | 65%             | No                                |
| Stone    | `5` | 65%             | No                                |
| Off      | `6` | None            | No                                |

## The four ages

Walls, farms and Town Centers do not count toward age requirements; a House counts in Nesting Age only.

| Age         | Cost                 |  Time | Requirement                   | Key unlocks                                                                       |
| ----------- | -------------------- | ----: | ----------------------------- | --------------------------------------------------------------------------------- |
| Nesting Age | Start                |     0 | None                          | Houses, Camps, Mill, Farms, Dock, Barracks, Palisades                             |
| Feather Age | 500 Food             |  85 s | 2 Nesting buildings           | Archery Range, Raptor Pens, Aerie, Blacksmith, Market, Towers, Stone Walls, Gates |
| Fang Age    | 800 Food, 200 Gold   | 105 s | 2 Feather buildings           | Extra Town Centers, Castle, Siege Pens, Shrine, Scriptorium, unique unit          |
| Tyrant Age  | 1,000 Food, 800 Gold | 125 s | 2 Fang buildings, or 1 Castle | Powderback, Skybomber, Cannon Galleon, Wonder, unique tech, Elite unique unit     |

## Economy technologies

| Technology       | Building    | Age     | Cost               | Time | Effect                                        |
| ---------------- | ----------- | ------- | ------------------ | ---: | --------------------------------------------- |
| Hide Jerkins     | Town Center | Nesting | 50 Gold            | 20 s | Villagers +15 HP, +1 melee / +2 pierce armour |
| Pack Harness     | Town Center | Feather | 175 Food, 50 Wood  | 50 s | Villagers +10% speed, +30% carry              |
| Saurian Carts    | Town Center | Fang    | 300 Food, 200 Wood | 55 s | Villagers +10% speed, +50% carry              |
| Town Watch       | Town Center | Feather | 75 Food            | 20 s | All buildings +4 sight                        |
| Double-Bit Axe   | Lumber Camp | Feather | 100 Food, 50 Wood  | 25 s | Woodcutters +20% speed                        |
| Bow Saw          | Lumber Camp | Fang    | 150 Food, 100 Wood | 40 s | Woodcutters +20% speed                        |
| Raptor-Drawn Saw | Lumber Camp | Tyrant  | 300 Food, 200 Wood | 60 s | Woodcutters +15% speed                        |
| Hadrosaur Collar | Mill        | Feather | 75 Food, 75 Wood   | 20 s | Farms +75 food                                |
| Heavy Plough     | Mill        | Fang    | 125 Food, 125 Wood | 35 s | Farms +125 food, farmers +10% speed           |
| Crop Rotation    | Mill        | Tyrant  | 250 Food, 250 Wood | 55 s | Farms +175 food                               |
| Gold Mining      | Mining Camp | Feather | 100 Food, 75 Wood  | 25 s | Gold miners +15% speed                        |
| Shaft Mining     | Mining Camp | Fang    | 200 Food, 150 Wood | 45 s | Gold miners +15% speed                        |
| Stone Mining     | Mining Camp | Feather | 100 Food, 75 Wood  | 25 s | Stone miners +15% speed                       |
| Gillnets         | Dock        | Feather | 100 Food, 150 Wood | 30 s | Fishing Boats +25% speed                      |
| Coinage          | Market      | Feather | 150 Food, 50 Gold  | 30 s | Market fee -15 percentage points              |

Back to the guide: [Economy](/economy).
