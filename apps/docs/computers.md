---
title: Computer players
description: The four computer difficulty levels, how computer players manage their towns and how allies work together.
---

# Computer players

Computer players follow the same rules as human players: they pay full costs, queue units and wait for buildings to finish. Only **Squire** (which gathers less) and **Tyrant** (which starts ahead and gathers, trains and researches faster) bend the economy rules.

## The four levels

| Level   | Max clicks per minute | Economy multiplier | Starting bonus        | Reaction delay | Target villagers | Play style                                                                                             |
| ------- | --------------------: | -----------------: | --------------------- | -------------: | ---------------: | ------------------------------------------------------------------------------------------------------ |
| Squire  |                    18 |              0.65× | None                  |            8 s |               22 | Slow and peaceful; waits at least 14 minutes before its first attack and sends small bands straight on |
| Knight  |                    21 |                 1× | None                  |            4 s |               42 | Same rules as you at an easy pace; an even fight for a normal player                                   |
| Warlord |                    40 |                 1× | None                  |          2.5 s |               62 | Same rules as you, faster hands, smarter planning, retreats from lost fights                           |
| Tyrant  |                   120 |               1.4× | +300 Food, Wood, Gold |          1.2 s |               78 | Gathers, trains and researches 40% faster, starts ahead and uses the fastest hands                     |

Computer players know two things you have to scout for: where every town stands and how large each army is. The rest they find out like you. They raid only the camps they have explored, count only the fleets they have seen, and adjust their ships to counter yours.

## Hands like a person

Every order a computer gives spends actions from a per-minute budget:

- Sending a group of units or placing a building costs **2 actions**.
- Training a unit, researching a technology or trading at the market costs **1 action**.
- In one decision it does one thing at a time, and clicking a second building on the same beat only works if that building is within one screen's distance.
- It keeps a small reserve of actions for defending its town, and rotates any job that had to wait so nothing gets stuck behind busy work.

## How computers fight

Above Squire, computer opponents vary their attacks instead of marching straight at your gate every time. Depending on their faction and what they have scouted, they launch raids on exposed camps, flank from another side of your town, send a feint to pull your army away, strike back right after defending a raid, or attack by air and sea.

On water maps (**The Long River**, **Shattered Isles** and **Frostfjord**), computer players scout the sea, keep warships grouped, guard fishing boats and docks, send damaged ships home for villagers to repair, and clear enemy fleets before sending Transport Ships across.

![Two allied fleets sail up to a town while its army waits on the shore](../../docs/allies.jpg)

## How computer allies work together

When two or more players share a side, computer allies coordinate both attacks and defence:

- **Shared targets and pacts:** Allies agree on one enemy town to strike. They gather on separate sides and attack at the same moment, or one runs a raid or feint 20 seconds early to draw defenders away before the main push hits.
- **Joining your attack:** Computer allies treat a human teammate like any other ally. When they see your army fighting in an enemy town, they march over to join the push.
- **Answering calls for help:** Press `N` when your land is attacked, and computer allies send soldiers immediately (even pulling troops back from an ongoing attack). Without a call, they still watch allied towns, send help once the danger is clear, or counter-attack the attacker's undefended town.

How reliably a computer ally coordinates depends on its difficulty:

| Level   | Plans joint attacks | Joins an ally's fight | Helps uncalled        | Strikes an attacker's empty town |
| ------- | ------------------- | --------------------- | --------------------- | -------------------------------- |
| Squire  | Seldom              | Seldom                | Occasionally (slowly) | Never                            |
| Knight  | Half the time       | Sometimes             | About half the time   | Rarely                           |
| Warlord | Most of the time    | Often                 | Almost always         | Often                            |
| Tyrant  | Nearly always       | Nearly always         | Always                | Frequently                       |
