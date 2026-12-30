#!/usr/bin/env bash
# Tries the game that pack.sh made, as a player gets it: unpacks it, draws pictures, and plays a little in a real window.
# It is for the CI, and leaves what it saw in the folder that is named. Needs no graphics card.
set -euo pipefail
SHOTS="${1:?Where to?}"
mkdir -p "$SHOTS"
SHOTS="$(cd "$SHOTS" && pwd)"
cd "$(dirname "$0")/.."
SAVE="$PWD/../../packages/sim/test/fixtures/old-save.json"
HERE="$PWD"
WORK="$(mktemp -d)/a folder with spaces"
mkdir -p "$WORK"
if [[ "$(uname -s)" == MINGW* ]]; then
  (cd "$WORK" && "$SYSTEMROOT/System32/tar.exe" -xf "$(cygpath -w "$HERE"/target/Age-of-Tyrants-Blood-*.zip)")
  GAME="$(echo "$WORK"/*/"Age of Tyrants.exe")"
  # Windows itself only has an OpenGL of 1997 when there is no graphics card
  curl -fsSL --retry 3 -o "$WORK/mesa.7z" https://github.com/pal1000/mesa-dist-win/releases/download/26.3.3/mesa3d-26.3.3-release-msvc.7z
  echo "13e1eac06eae95235d9fc539479e76249aae620073db2a9f3724c25a4d92f48c  $WORK/mesa.7z" | sha256sum -c - >/dev/null
  7z e -y -o"$(cygpath -w "$(dirname "$GAME")")" "$(cygpath -w "$WORK/mesa.7z")" x64/opengl32.dll x64/libgallium_wgl.dll >/dev/null
  export GALLIUM_DRIVER=llvmpipe
else
  tar -C "$WORK" -xf "$HERE"/target/Age-of-Tyrants-Blood-*.tar.gz
  GAME="$(echo "$WORK"/*/age-of-tyrants)"
  Xvfb :77 -screen 0 1500x960x24 >/dev/null 2>&1 &
  trap 'kill $(jobs -p) 2>/dev/null || true' EXIT
  export DISPLAY=:77
  sleep 2
  openbox >/dev/null 2>&1 &
  ldd "$GAME"
fi
export TYRANTS_HOME="$WORK/home"
cd "$WORK"
# a battle that runs is saved when the game closes
played() { grep -q '"map":"river"' "$TYRANTS_HOME"/saves/*.json || { echo "No battle was played on the map that was chosen." >&2; exit 1; }; }

"$GAME" --picture "$SHOTS/setup.png" --screen setup
"$GAME" --picture "$SHOTS/town.png" --load "$SAVE" --me 2 --select 7,8 --look 81,47,1 --ticks 300 --scale 1.5
"$GAME" --picture "$SHOTS/river.png" --load "$SAVE" --screen field --look 70,40,1 --reveal

if [[ "$(uname -s)" == MINGW* ]]; then
  powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$HERE/scripts/try.ps1")" -Game "$(cygpath -w "$GAME")" -Shots "$(cygpath -w "$SHOTS")"
  played
  exit
fi
"$GAME" --size 1000,660 &
PLAYED=$!
sleep 8
WINDOW="$(xdotool search --onlyvisible --name '^Age of Tyrants$' | tail -1)"
see() { import -window root "$SHOTS/$1.png"; }
click() { xdotool mousemove --window "$WINDOW" "$1" "$2"; sleep .5; xdotool click 1; sleep "$3"; }
see window-1-title
click 130 602 2
click 880 258 1 # the list of maps
see window-2-list
xdotool key Down Return
sleep 2
see window-3-setup
xdotool click --repeat 12 --delay 50 5
sleep 1
click 830 495 14 # March
see window-4-battle
xdotool mousemove --window "$WINDOW" 500 250 key h
xdotool click --repeat 3 --delay 300 4
sleep 2
see window-5-near
xdotool key F11
sleep 3
see window-6-full
xdotool getwindowgeometry "$WINDOW" | grep -q 'Geometry: 1500x960' || { echo "It does not fill the screen." >&2; exit 1; }
xdotool key F11
sleep 2
kill -0 "$PLAYED"
xdotool key alt+F4
for _ in {1..20}; do kill -0 "$PLAYED" 2>/dev/null || break; sleep .5; done
if kill -0 "$PLAYED" 2>/dev/null; then echo "It does not close." >&2; exit 1; fi
wait "$PLAYED"
played
