---
title: Units and counters
description: Complete unit stats, attack bonuses, line upgrades, formations, stances and combat formulas.
---

# Units and counters

Armour is listed as **melee / pierce**. Attack rate is seconds between shots. All stats below are base values before faction perks and upgrades.

## Land units

| Unit        | Building      | Age     | Cost       |  HP | Atk | Range | Rate | Armour | Speed | Anti-air | Bonuses                                                                |
| ----------- | ------------- | ------- | ---------- | --: | --: | ----: | ---: | ------ | ----: | -------- | ---------------------------------------------------------------------- |
| Villager    | Town Center   | Nesting | 50 F       |  30 |   3 |     0 |  2.0 | 0 / 0  |  1.00 | No       | +3 building                                                            |
| Militia     | Barracks      | Nesting | 60 F, 20 G |  42 |   4 |     0 |  2.0 | 0 / 1  |  1.00 | No       | +2 building                                                            |
| Spearman    | Barracks      | Feather | 35 F, 25 W |  45 |   3 |     0 |  2.6 | 0 / 0  |  1.05 | No       | +15 mounted, +12 heavy                                                 |
| Archer      | Archery Range | Feather | 25 W, 45 G |  32 |   4 |   4.5 |  2.0 | 0 / 0  |  1.00 | Yes      | +2 air                                                                 |
| Skirmisher  | Archery Range | Feather | 25 F, 35 W |  34 |   2 |   4.5 |  2.8 | 0 / 3  |  1.02 | Yes      | +4 archer, +8 air                                                      |
| Dune Runner | Archery Range | Fang    | 40 W, 65 G |  55 |   6 |   4.0 |  2.0 | 0 / 1  |  1.55 | Yes      | +1 infantry                                                            |
| Flanker     | Raptor Pens   | Nesting | 80 F       |  50 |   4 |     0 |  2.0 | 0 / 2  |  1.70 | No       | +10 shaman, +5 siege, +2 archer                                        |
| Royal Guard | Raptor Pens   | Fang    | 60 F, 75 G | 105 |  10 |     0 |  1.9 | 2 / 2  |  1.40 | No       | None                                                                   |
| Shaman      | Shrine        | Fang    | 100 G      |  32 |   0 |   8.0 |  1.0 | 0 / 0  |  0.80 | No       | Heals within 7 tiles (except ships and siege), converts, carries relic |

## Siege units

| Unit         | Building   | Age    | Cost         |  HP | Atk | Range (min) | Rate | Armour | Speed | Splash | Bonuses                 |
| ------------ | ---------- | ------ | ------------ | --: | --: | ----------- | ---: | ------ | ----: | -----: | ----------------------- |
| Breacher     | Siege Pens | Fang   | 160 W, 75 G  | 230 |   8 | 0           |  3.0 | 1 / 14 |  0.72 |      0 | +95 building, +60 wall  |
| Spinethrower | Siege Pens | Fang   | 160 W, 135 G |  90 |  38 | 7.0 (2)     |  6.0 | 0 / 6  |  0.68 |    1.1 | +25 building, +12 siege |
| Powderback   | Siege Pens | Tyrant | 225 W, 225 G | 130 |  45 | 10.0 (3)    |  6.5 | 2 / 6  |  0.62 |    0.7 | +180 building, +40 ship |

## Air units

| Unit      | Building | Age     | Cost         |  HP | Atk | Range | Rate | Armour | Speed | Anti-air | Bonuses                   |
| --------- | -------- | ------- | ------------ | --: | --: | ----: | ---: | ------ | ----: | -------- | ------------------------- |
| Skyback   | Aerie    | Feather | 60 F, 20 G   |  38 |   4 |   2.5 |  2.2 | 0 / 0  |  2.30 | Yes      | +2 villager (sight 10)    |
| Skylancer | Aerie    | Fang    | 70 F, 60 G   |  80 |   8 |   1.2 |  2.0 | 1 / 1  |  2.05 | Yes      | +12 air, +8 siege         |
| Skybomber | Aerie    | Tyrant  | 100 F, 140 G |  95 |  28 |   0.5 |  5.0 | 0 / 1  |  1.55 | No       | +60 building (splash 1.2) |

## Water and amphibious units

| Unit           | Domain | Age     | Cost         |  HP | Atk | Range (min) | Rate | Armour | Speed | Anti-air | Bonuses                                 |
| -------------- | ------ | ------- | ------------ | --: | --: | ----------- | ---: | ------ | ----: | -------- | --------------------------------------- |
| Fishing Boat   | Water  | Nesting | 75 W         |  60 |   0 | 0           |  2.0 | 0 / 4  |  1.20 | No       | Carries 20 food                         |
| Transport Ship | Water  | Nesting | 125 W        | 160 |   0 | 0           |  2.0 | 3 / 8  |  1.50 | No       | Carries 12 land or amphibious units     |
| Galley         | Water  | Feather | 90 W, 30 G   | 125 |   6 | 5.5         |  2.6 | 0 / 6  |  1.45 | Yes      | +12 ship, +5 amph, +3 building, +2 air  |
| Fire Ship      | Water  | Feather | 75 W, 45 G   | 130 |   3 | 2.0         |  0.5 | 0 / 6  |  1.40 | No       | +6 swimmer                              |
| Marsh Ranger   | Amph   | Feather | 70 F, 45 G   |  95 |   8 | 0           |  2.0 | 2 / 3  |  1.15 | No       | +4 ship, +3 villager (mounted, swimmer) |
| Tide Rider     | Water  | Fang    | 80 F, 50 G   | 120 |  11 | 0           |  1.9 | 1 / 3  |  1.85 | No       | +17 ship (swimmer)                      |
| Cannon Galleon | Water  | Tyrant  | 200 W, 150 G | 140 |  40 | 11.0 (2)    |  8.0 | 0 / 6  |  1.25 | No       | +160 building (splash 0.6)              |

## Unit line upgrades

Every upgrade below also changes the look of all units in that line, those already on the field included.

| Upgrade          | Base unit    | Building      | Age     | Cost         | Time | Stat gains                                  |
| ---------------- | ------------ | ------------- | ------- | ------------ | ---: | ------------------------------------------- |
| Man-at-Arms      | Militia      | Barracks      | Feather | 100 F, 40 G  | 30 s | +5 HP, +2 atk                               |
| Longsword        | Man-at-Arms  | Barracks      | Fang    | 200 F, 65 G  | 40 s | +13 HP, +3 atk, +1 melee armour             |
| Champion         | Longsword    | Barracks      | Tyrant  | 500 F, 250 G | 60 s | +15 HP, +4 atk, +1 pierce armour            |
| Pikeman          | Spearman     | Barracks      | Fang    | 215 F, 90 G  | 40 s | +10 HP, +1 atk, +9 vs mounted, +12 vs heavy |
| Halberdier       | Pikeman      | Barracks      | Tyrant  | 300 F, 350 G | 50 s | +8 HP, +2 atk, +12 vs mounted, +16 vs heavy |
| Crossbowman      | Archer       | Archery Range | Fang    | 125 F, 75 G  | 30 s | +6 HP, +1 atk, +0.6 range                   |
| Arbalester       | Crossbowman  | Archery Range | Tyrant  | 350 F, 300 G | 45 s | +8 HP, +2 atk                               |
| Elite Skirmisher | Skirmisher   | Archery Range | Fang    | 230 W, 130 G | 40 s | +6 HP, +1 atk, +1 pierce armour, +5 vs air  |
| Dune Raider      | Dune Runner  | Archery Range | Tyrant  | 500 F, 350 G | 50 s | +20 HP, +2 atk, +1 melee armour             |
| Outrider         | Flanker      | Raptor Pens   | Fang    | 150 F, 50 G  | 35 s | +18 HP, +3 atk                              |
| Night Talon      | Outrider     | Raptor Pens   | Tyrant  | 450 F, 350 G | 50 s | +18 HP, +2 atk, +1 melee armour             |
| Crown Guard      | Royal Guard  | Raptor Pens   | Tyrant  | 300 F, 300 G | 60 s | +35 HP, +3 atk, +1 pierce armour            |
| Gatecrusher      | Breacher     | Siege Pens    | Tyrant  | 300 F, 200 G | 50 s | +80 HP, +3 atk, +40 vs building             |
| Bonecaster       | Spinethrower | Siege Pens    | Tyrant  | 500 F, 300 G | 50 s | +30 HP, +14 atk, +1 range                   |
| Storm Lancer     | Skylancer    | Aerie         | Tyrant  | 400 F, 300 G | 50 s | +30 HP, +3 atk                              |
| War Galley       | Galley       | Dock          | Fang    | 230 F, 100 G | 40 s | +20 HP, +1 atk, +0.6 range                  |
| Galleon          | War Galley   | Dock          | Tyrant  | 400 F, 315 W | 55 s | +35 HP, +2 atk                              |
| Elite unique     | Unique unit  | Castle        | Tyrant  | 800 F, 600 G | 60 s | +20% HP, +20% atk                           |

## Exact combat rules

| Rule                 | Exact value                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Minimum damage       | 1 per hit, applied before the elevation bonus or penalty                                                                                                                                                     |
| Elevation bonus      | +25% damage downhill (> +0.45 elevation), -20% uphill (< -0.45 elevation); units only                                                                                                                        |
| Anti-air             | Archers, Skirmishers, Dune Runners, Shade Agents, Siege Wardens, Galleys, Skybacks, Skylancers, and arrow buildings (Town Center, Watch Tower, Castle); bombers, siege and Cannon Galleons cannot hit flyers |
| Shaman conversion    | 6.5 s standard, 9 s unique, 11 s heavy (including heavy unique units); Amber Sight +35%, Pale Covenant +25%                                                                                                  |
| Shaman healing       | Heals friendly units within 7 tiles, everyone except ships and siege                                                                                                                                         |
| Stealth detection    | Shade Agent revealed for 3.5 s after attacking or taking damage, within 2.4 tiles of enemy unit, or 5 of shooter building                                                                                    |
| Call allies cooldown | 40 seconds (`N`); allies whose own town is under attack keep their soldiers at home                                                                                                                          |

## Formations and stances

| Formation | Layout                                                          |
| --------- | --------------------------------------------------------------- |
| Line      | Broad ranks: melee in front, ranged behind, siege at the rear   |
| Box       | Melee ring outside protecting archers, shamans and siege inside |
| Spread    | Wide gaps so splash hits only its target (weak in close melee)  |
| Flank     | Two wings with a gap between them to hit from both sides        |

| Stance       | Behaviour                                                       |
| ------------ | --------------------------------------------------------------- |
| Aggressive   | Chases any enemy in sight                                       |
| Defensive    | Engages enemies within 6 tiles and returns to post past 7 tiles |
| Stand ground | Holds position and attacks only enemies within reach            |
| No attack    | Holds fire completely                                           |

Back to the guide: [Combat](/combat).
