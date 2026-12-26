---
title: Combat
description: Unit counters on land, water and air, formations, stances, siege and calling allies.
---

# Combat

Most fights in Age of Tyrants come down to matching the right unit against what your opponent trained. Scout early, see which buildings they put up, and bring the counter.

## Land counters

| Unit (upgrades)                            | Building      | Age                  | Strong against                                    | Watch out for                        |
| ------------------------------------------ | ------------- | -------------------- | ------------------------------------------------- | ------------------------------------ |
| Militia (Man-at-Arms, Longsword, Champion) | Barracks      | Nesting              | Spearmen, buildings, general melee                | Archers, heavy cavalry               |
| Spearman (Pikeman, Halberdier)             | Barracks      | Feather              | Flankers, Royal Guards, heavy beasts (no gold)    | Archers, Militia                     |
| Archer (Crossbowman, Arbalester)           | Archery Range | Feather              | Infantry, flyers                                  | Skirmishers, Flankers, Spinethrowers |
| Skirmisher (Elite Skirmisher)              | Archery Range | Feather              | Archers (+4), flyers (+8 / +13), no gold          | Melee infantry, cavalry              |
| Dune Runner (Dune Raider)                  | Archery Range | Fang                 | Infantry, slow melee (hit and run), flyers        | Skirmishers, Spearmen                |
| Flanker (Outrider, Night Talon)            | Raptor Pens   | Feather (1 at start) | Shamans (+10), siege (+5), archers (+2)           | Spearmen, Royal Guards               |
| Royal Guard (Crown Guard)                  | Raptor Pens   | Fang                 | Archers, infantry, raids                          | Spearmen, Shamans                    |
| Shaman                                     | Shrine        | Fang                 | Expensive slow units (conversion), healing allies | Flankers, archers                    |

- **Shamans** heal wounded friendly land and air units nearby (not ships or siege), carry amber relics into Shrines, and convert enemy units. Standard units take about 6.5 seconds to convert, unique units take 9 seconds, and heavy beasts take 11 seconds, also when they are unique. **Amber Sight** (+35%) and the Pale Covenant bonus (+25%) speed this up.
- **High ground matters.** A unit attacking downhill (at least 0.45 elevation higher) deals **25% more damage**; attacking uphill deals **20% less damage**. Take hills before a fight when you can.
- **Armour and Blacksmith upgrades.** Melee hits check melee armour; arrows and javelins check pierce armour. Research **Ballistics** at the Scriptorium in the Fang Age so your ranged units and towers lead moving targets.

## Water and amphibious combat

![Ships, crocodile riders and flyers fight in a strait](../../docs/sea.jpg)

Naval combat runs on a clear three-way triangle:

- **Galleys** (War Galley, Galleon) beat **Fire Ships**. Galleys outrange them (5.5 tiles base), deal +12 bonus damage to ships, and can shoot flyers.
- **Fire Ships** beat **Tide Riders** and swimming crocodiles. Their close-range flame fires every half-second with +6 bonus damage against swimmers.
- **Tide Riders** (plesiosaur lancers) beat **Galleys**. They are fast (1.85 speed) and deal +17 bonus damage against ships.

Three more water units fill special roles:

- **Marsh Rangers** (giant crocodile riders, Feather Age at a Dock) fight on both land and water. Raid coastal villagers from the river, then slip back into the water when foot soldiers arrive.
- **Cannon Galleons** (Tyrant Age) fire cannonballs from 11 tiles away with +160 bonus damage against buildings, safely outside Castle range.
- **Transport Ships** carry up to 12 land or amphibious units. Right-click a Transport Ship to board it. Right-click a shoreline to sail over and land everyone, or use the **Unload** button.

Land soldiers stay on land and ships stay at sea unless you give them a direct order. Idle land units that take fire from a warship they cannot hit step back out of its range automatically. Villagers can also repair damaged ships and siege beasts.

## Air combat

Flyers ignore water, forests and walls, so they work well for scouting and raiding behind enemy lines.

- **Skyback** (Feather Age): fast Pteranodon scout (sight 10, speed 2.3) with a light javelin (+2 against villagers).
- **Skylancer** (Storm Lancer, Fang Age): diving hunter that beats other flyers (+12 against air) and picks off siege beasts (+8 against siege).
- **Skybomber** (Tyrant Age): Quetzalcoatlus that drops splash bombs (radius 1.2) on the move with +60 bonus damage against buildings. It cannot attack other flyers, so escort it with Skylancers.

Only units with anti-air weapons (Archers, Skirmishers, Dune Runners, Shade Agents, Siege Wardens, Galleys, Skybacks and Skylancers) plus Town Centers, Watch Towers and Castles can hit flyers. Research **Sky Nets** at the Scriptorium to give arrow-firing buildings +8 damage against flyers.

## Siege and fortifications

![Archers and a crocodile rider at the walls of a castle in the snow](../../docs/snow.jpg)

| Unit (upgrade)            | Age    | Role                                                                                                       |
| ------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| Breacher (Gatecrusher)    | Fang   | Armoured Triceratops (14 pierce armour) that smashes gates (+60 vs walls) and buildings (+95 / +135)       |
| Spinethrower (Bonecaster) | Fang   | Stegosaurus catapult (range 7 / 8, minimum range 2) with splash damage against packed infantry and archers |
| Powderback                | Tyrant | Ankylosaurus artillery (range 10, minimum range 3, +180 vs buildings, +40 vs ships) that outranges Castles |

Research **Siege Engineers** at the Scriptorium in the Tyrant Age to give ranged siege +1 range and all siege +20% bonus damage against buildings.

To defend your town, build **Palisades**, **Stone Walls** and **Gates** (press `R` to turn a gate while placing it; gates open automatically for you and your allies). **Watch Towers** hold 5 garrisoned units (range 8), **Town Centers** hold 15 (range 6.5) and **Castles** hold 20 (range 9, 4 base arrows). Units sheltered inside heal over time and add extra arrows (up to 12 units counted).

## Formations and stances

A group of units lines up in formation on its first steps and marches at the speed of its slowest member, keeping melee troops in front, ranged behind and siege at the rear.

| Formation | Use it for                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------------- |
| Line      | Standard fighting front, broad ranks                                                                            |
| Box       | Protecting archers, shamans and siege inside a ring of melee units                                              |
| Spread    | Facing Skybombers, Storm Quetzals or Spinethrowers; wide gaps mean a blast hits only its target (weak in melee) |
| Flank     | Splitting into two wings to hit a position from both sides                                                      |

| Stance       | Behaviour                                                    |
| ------------ | ------------------------------------------------------------ |
| Aggressive   | Chases any enemy in sight                                    |
| Defensive    | Engages nearby enemies and returns to its post after 7 tiles |
| Stand ground | Holds position and attacks only enemies within reach         |
| No attack    | Holds fire completely                                        |

![Riders and a flyer break into a desert town](../../docs/desert.jpg)

## Calling allies for help

When you have living allies and enemies attack your land, press `N` or click the **Call allies** horn button. You can call once every **40 seconds**.

- Computer allies send a relief force at once, even pulling some soldiers off an attack of their own.
- Human allies see where the attack is happening.
- Without a call, computer allies still notice severe danger to your town, but they react slower and send fewer troops.
