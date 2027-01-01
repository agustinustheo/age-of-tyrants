---
title: Maps and computers
description: Map tile dimensions, victory timers, computer difficulty settings, action budgets and ally coordination rates.
---

# Maps and computers

## Map dimensions

| Size     | 2 players | 3 players | 4 players | 5 players | 6 players |
| -------- | --------: | --------: | --------: | --------: | --------: |
| Small    |   80 × 80 |   96 × 96 | 108 × 108 | 120 × 120 | 132 × 132 |
| Standard | 139 × 139 | 167 × 167 | 187 × 187 | 208 × 208 | 229 × 229 |
| Large    | 160 × 160 | 192 × 192 | 216 × 216 | 240 × 240 | 264 × 264 |

- **Small** uses ring placement with a fishing pond near home on dry maps and fish along every shore.
- **Standard** and **Large** use vast land generation with fairness checks on resources, land area and distance to nearest opponent.

## Victory timers and online limits

| Rule                     | Value                                              |
| ------------------------ | -------------------------------------------------- |
| Wonder cost and build    | 1,000 Wood, 1,000 Gold, 1,000 Stone; 500 s (1 vil) |
| Wonder / Relic hold time | 200 seconds                                        |
| No-rebuild countdown     | 5 minutes (resets if a side can rebuild)           |
| Watch time limits        | None, 30, 60 or 90 minutes                         |
| Room seats / viewers     | Up to 6 player seats, up to 6 viewers              |
| Disconnect takeover      | Knight computer takes over after 20 seconds        |
| Seat memory              | 3 hours in browser                                 |

## Computer difficulty levels

**Load kept** is how much of each dropped-off load reaches the computer's stock (villagers gather at normal speed). Only **Tyrant** also trains and researches 40% faster; Squire trains and researches at normal speed.

| Level   | Max APM | Load kept | Train and research | Starting bonus        | Reaction | Think | Target villagers | First attack wait |
| ------- | ------: | --------: | -----------------: | --------------------- | -------: | ----: | ---------------: | ----------------: |
| Squire  |      18 |       65% |                 1× | None                  |      8 s | 2.6 s |               22 |            14 min |
| Knight  |      21 |      100% |                 1× | None                  |      4 s | 2.4 s |               42 |              None |
| Warlord |      40 |      100% |                 1× | None                  |    2.5 s | 1.2 s |               62 |              None |
| Tyrant  |     120 |      140% |               1.4× | +300 Food, Wood, Gold |    1.2 s | 0.6 s |               78 |              None |

### Action budget rules

| Action                                    | Cost      |
| ----------------------------------------- | --------- |
| Move a group or place a building          | 2 actions |
| Train, research, set rally or trade       | 1 action  |
| Maximum spent in one decision             | 2 actions |
| Reserve kept for emergencies              | 2 actions |
| Max distance for a second click same tick | 25 tiles  |

## Computer ally coordination

| Level   | Plans joint attacks | Joins ally's fight | Waits for ally | Helps uncalled | Notices raid after | Counter-attacks empty town |
| ------- | ------------------: | -----------------: | -------------: | -------------: | -----------------: | -------------------------: |
| Squire  |                 10% |                10% |            0 s |            25% |               16 s |                         0% |
| Knight  |                 50% |                40% |           35 s |            55% |               10 s |                        10% |
| Warlord |                 85% |                80% |           80 s |            90% |                6 s |                        30% |
| Tyrant  |                 97% |                95% |           90 s |           100% |                3 s |                        40% |

Back to the guide: [Maps and winning](/maps) and [Computer players](/computers).
