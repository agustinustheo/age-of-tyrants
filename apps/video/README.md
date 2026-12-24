# The trailer

These scripts make the Age of Tyrants trailer from the real game, its paintings and its own music and sounds. They need Node 22, Google Chrome and ffmpeg (`/opt/homebrew/bin/ffmpeg`, or set `FFMPEG`). Nothing is installed and nothing in the game is changed.

```sh
node apps/video/capture.mjs --all     # records every shot, a few minutes
node apps/video/edit.mjs              # cuts the trailer, about 4 minutes
```

The result is `apps/video/work/trailer.mp4` with `poster.png` beside it: 62.8 seconds, 1920 x 1080, 60 frames a second, H.264 with AAC sound. `trailer-small.mp4` is the same film under 40 MB, for sending. Set `TRAILER_WORK` to keep the working files somewhere else. The `work` folder is never committed.

## The idea

It opens in the middle of a chase: a scout rides for home with wild raptors behind him. Then four ages, each bigger than the last. The same town grows from a hall and three houses into a walled city with a Wonder, and the armies around it grow with it. Then the eight factions, each with its name, its painting and its own unit in the game, two beats each. The title lands on the last big hit of the music and the film is over four seconds later.

## How a shot is recorded

`capture.mjs` starts the game's own server and a headless Chrome with a throwaway profile. `lib/rig.js` runs in the game's page. It builds a world and a view from the game's modules, places buildings and units, and gives them orders through `World.exec`, the same way a player's clicks do. For every frame of video it steps the simulation a fixed amount, draws at twice the size and reads the picture back, so the result is smooth however slowly it renders, and the same every time.

Each scene is set up for the camera: who stands where, which building is already damaged, when a gate gives way. The game then plays it. What you see is the game's own drawing, with the fog of war and the controls left off. One more thing is left off for the recording only: the pink flash the game gives a unit or a building when it is hit, which looks like a fault in a film. A shot can ask for it back with `flash: true`.

Nobody should stand in a wall. After a shot is recorded, the rig prints `near`: every large land unit that came closer to a building than its own body allows, with how far, when, and which building. An empty `near` is what you want, except for a ram at the gate it is breaking.

`shots.js` holds the shots. To look at a few moments of one before recording it:

```sh
node apps/video/capture.mjs --stills 0.1,1.4,2.7 g2
```

## How it is cut

`edit.mjs` holds the cut list, the words and the sound cues at the top. Every cut sits on a beat of the title theme, which `analyze.mjs` measured (a beat every 0.68 seconds; the trailer uses the theme from 2:01 to its end; the title lands on its last big hit at 3:00, and the roar of a Tyrannosaurus carries the last seconds). The sounds are the ones the game would have played for what happens in each shot, taken from `audio/` with the game's own loudness for each.

The words are drawn by the game's page in the game's fonts. The sound is levelled to about -14 LUFS with true peaks under -1 dB, and `work/trailer.json` records what was measured.

## Changing a painting

The paintings come from `packages/assets/concept/`, or from `concept/` in a checkout that still has the old layout. To use others:

```sh
node apps/video/edit.mjs --art /path/to/folder
node apps/video/edit.mjs --painting emerald=/path/to/emerald.png
```

The shots do not need to be recorded again for that.

## Ports

48940 the game, 48941 the frames, 48942 Chrome while recording. 48943 and 48944 while the words are drawn. Everything is stopped when a script ends.
