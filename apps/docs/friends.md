---
title: Play with friends
description: Open rooms, invite friends by link or five-letter code, reconnect after drops and hand over hosting.
---

# Play with friends

Everyone in a match must open the same server, because a room only exists on the server where it was opened. You can play on the public site at [age-of-tyrants.agustinustheoo.workers.dev](https://age-of-tyrants.agustinustheoo.workers.dev), host a local game on your network with `pnpm host`, or deploy your own server on Cloudflare, Railway or Docker (see [Hosting](./hosting.md)).

## Opening and joining a room

1. Choose **Play with friends** on the title screen and enter your name.
2. One player clicks **Open a new battle**. The room shows an invitation link and a five-letter code.
3. Send the link or read out the code. Friends open the link directly, or choose **Play with friends** and type the code. On a local server with room listing enabled, open rooms also appear in the list.
4. A room holds up to **6 seats** for human and computer players in any mix. Each player picks their faction and side (1 to 6), and the host configures the map, map size, starting stock, speed and any computer seats.
5. Everyone else clicks **I am ready**, then the host clicks **March**.

## During a battle

- Press `Enter` to chat with the other players.
- **Anyone can pause** (`P` or `F3`) and resume the battle.
- **Only the host changes the speed** (`+` / `-` or in the Game menu).
- Leaving the Game menu open does not pause an online battle.

## Dropping out and coming back

If a player loses their connection, reloads or closes the browser tab, the battle keeps going for everyone else.

- After **20 seconds** away, a **Knight** computer takes over that player's town so it does not sit idle.
- Your browser remembers your seat for **three hours**. Reopen the game and click **Return to your friends' battle** on the title screen, or open the room link again, to take back control of your town.
- If the **host** leaves or disconnects, the next human player still in the room takes over as host automatically.

## Letting others watch

Share the same invitation link with people who want to watch. If all six seats are taken or the battle has already started, the link opens the live battle as a viewer automatically. While a room is still open, any guest can also click **Only watch** to give up their seat and spectate. Up to **6 people** can watch at once, and the players see who is watching. See [Watch a battle](./watch.md) for viewer controls.

## Inside a claude.ai artifact

Age of Tyrants can also run inside a claude.ai artifact that provides the `room` capability. No separate server is needed there, though only signed-in members of the owner's organisation and invited guests can join each other by opening the same page and entering the room code.
