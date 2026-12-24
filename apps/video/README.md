# The trailer

These scripts make the Age of Tyrants trailer from the real game, its paintings and its own music and sounds. They need Google Chrome and ffmpeg (`/opt/homebrew/bin/ffmpeg`, or set `FFMPEG`) on the computer that runs them, beside what the game needs. Nothing in the game is changed.

```sh
pnpm install
pnpm build                            # the shots are recorded from the built game
node apps/video/capture.mjs --all     # records every shot, a few minutes
node apps/video/edit.mjs              # cuts the trailer, about 4 minutes
```

Run the two scripts with `node`, on the computer that has Chrome and a graphics card: they draw the game in a real browser.

The result is `apps/video/work/trailer.mp4` with `poster.png` beside it: 62.8 seconds, 1920 x 1080, 60 frames a second, H.264 with AAC sound. `trailer-small.mp4` is the same film under 40 MB, for sending. Set `TRAILER_WORK` to keep the working files somewhere else. The `work` folder is never committed.

## The idea

It opens in the middle of a chase: a scout rides for home with wild raptors behind him. Then four ages, each bigger than the last. The same town grows from a hall and three houses into a walled city with a Wonder, and the armies around it grow with it. Then the eight factions, each with its name, its painting and its own unit in the game, two beats each. The title lands on the last big hit of the music and the film is over four seconds later.

## How a shot is recorded

`capture.mjs` starts the game's own server (`apps/server`) with the built page (`apps/web/dist`), and a headless Chrome with a throwaway profile. `lib/rig.js` runs in that page and reaches the game through `window.game`: `game.begin()` makes the world and the view of a shot, as it does for a battle. The rig then places buildings and units and gives them orders through `World.exec`, the same way a player's clicks do. The game's own frame loop is held back. For every frame of video the rig steps the simulation a fixed amount, draws at twice the size and reads the picture back, so the result is smooth however slowly it renders, and the same every time.

The built page keeps the game's tables to itself, so `capture.mjs` reads the units, buildings and factions from `@tyrants/sim` and hands them to the rig. The music, the sounds and the paintings are read from the folders of `@tyrants/assets`, because ffmpeg needs the files themselves.

Each scene is set up for the camera: who stands where, which building is already damaged, when a gate gives way. The game then plays it. What you see is the game's own drawing, with the fog of war and the controls left off. One more thing is left off for the recording only: the pink flash the game gives a unit or a building when it is hit, which looks like a fault in a film. A shot can ask for it back with `flash: true`.

Nobody should stand in a wall. After a shot is recorded, the rig prints `near`: every large land unit that came closer to a building than its own body allows, with how far, when, and which building. An empty `near` is what you want, except for a ram at the gate it is breaking.

`shots.js` holds the shots. To look at a few moments of one before recording it:

```sh
node apps/video/capture.mjs --stills 0.1,1.4,2.7 g2
```

## How it is cut

`edit.mjs` holds the cut list, the words and the sound cues at the top. Every cut sits on a beat of the title theme, which `analyze.mjs` measured (a beat every 0.68 seconds; the trailer uses the theme from 2:01 to its end; the title lands on its last big hit at 3:00, and the roar of a Tyrannosaurus carries the last seconds). The sounds are the ones the game would have played for what happens in each shot, taken from `audio/` with the game's own loudness for each.

The words are drawn by the game's page in the game's fonts. The sound is levelled to about -14 LUFS with true peaks under -1 dB, and `work/trailer.json` records what was measured.

To try a part of the cut without the rest, for example after a change to a shot:

```sh
node apps/video/capture.mjs n1
node apps/video/edit.mjs --cut n1     # -> work/test/test.mp4, with its words, sounds and music
```

## After the game changes

The shots were staged for the game as it was when the trailer was made: who stands where, how long a gate holds, when a blow lands. A change to the rules or to the drawing can move any of that. Before a new trailer is rendered, look at each shot again (`--stills`, and the `near` the rig prints) and stage again what no longer fits.

## Changing a painting

The paintings come from `packages/assets/concept/`. To use others:

```sh
node apps/video/edit.mjs --art /path/to/folder
node apps/video/edit.mjs --painting emerald=/path/to/emerald.png
```

The shots do not need to be recorded again for that.

## Ports

48940 the game, 48941 the frames, 48942 Chrome while recording. 48943 and 48944 while the words are drawn. Everything is stopped when a script ends.
