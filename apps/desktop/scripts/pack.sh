#!/usr/bin/env bash
# Makes the game for Linux or Windows, whichever this is: apps/desktop/target/Age-of-Tyrants-Blood-<version>-<system>.tar.gz or .zip,
# a folder that has everything in it and runs from anywhere. On a Mac that is app.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(<version)"
case "$(uname -s)" in
  Linux) SYSTEM="linux-$(uname -m)" ;;
  MINGW*) SYSTEM=windows-x86_64 ;;
  *) echo "pack.sh: this needs Linux or Windows." >&2; exit 1 ;;
esac

[[ -s target/models.bin ]] || ./scripts/models.sh
./scripts/native.sh
./scripts/blood.sh build tyrants.client.main --release -o target/tyrants-client

WORK="$(mktemp -d "${TMPDIR:-/tmp}/tyrants-pack.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
NAME="Age-of-Tyrants-Blood-$VERSION-$SYSTEM"
TO="$WORK/$NAME"
mkdir -p "$TO/licences"
cp -R target/models.bin ../../packages/assets/art ../../packages/assets/audio "$TO"
cp ../../LICENSE "$TO/licences/game.txt"
cp ../../packages/assets/LICENSE "$TO/licences/art-and-sound.txt"
cp client/fonts/OFL.txt "$TO/licences/fonts.txt"
cp client/native/licences/* "$TO/licences"

rm -f "target/$NAME".*
if [[ "$SYSTEM" == windows* ]]; then
  EXE="$TO/Age of Tyrants.exe"
  if [[ -f target/tyrants-client.exe ]]; then cp target/tyrants-client.exe "$EXE"; else cp target/tyrants-client "$EXE"; fi
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dress.ps1 -Exe "$(cygpath -w "$EXE")" -Icon "$(cygpath -w client/icon.ico)"
  # the tar of Windows also writes zip files
  (cd "$WORK" && "$SYSTEMROOT/System32/tar.exe" -a -cf "$NAME.zip" "$NAME")
  mv "$WORK/$NAME.zip" target/
  echo "Made apps/desktop/target/$NAME.zip"
else
  cp target/tyrants-client "$TO/age-of-tyrants"
  strip "$TO/age-of-tyrants"
  tar -C "$WORK" --owner=0 --group=0 -czf "target/$NAME.tar.gz" "$NAME"
  echo "Made apps/desktop/target/$NAME.tar.gz"
fi
