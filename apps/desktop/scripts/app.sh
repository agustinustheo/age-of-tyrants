#!/usr/bin/env bash
# Makes apps/desktop/target/Age of Tyrants.app, which has everything in it and runs from any folder.
# SIGN names a certificate, to give the app to others. Without it the app is for this computer.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(uname -s)" == Darwin ]] || { echo "app.sh: this needs a Mac." >&2; exit 1; }
ID=com.mitrateklabs.ageoftyrants
VERSION="$(plutil -extract version raw ../../package.json)"
SIGN="${SIGN:--}"

./scripts/models.sh
./scripts/blood.sh build tyrants.client.main --release -o target/tyrants-client

WORK="$(mktemp -d "${TMPDIR:-/tmp}/tyrants-app.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
APP="$WORK/Age of Tyrants.app"
RES="$APP/Contents/Resources"
mkdir -p "$APP/Contents/MacOS" "$RES/licences" "$WORK/icon.iconset"
cp target/tyrants-client "$APP/Contents/MacOS/Age of Tyrants"
cp -R target/models.bin ../../packages/assets/art ../../packages/assets/audio "$RES"
cp ../../LICENSE "$RES/licences/game.txt"
cp ../../packages/assets/LICENSE "$RES/licences/art-and-sound.txt"
cp client/fonts/OFL.txt "$RES/licences/fonts.txt"

# the icon of the website, with the margin that icons have on a Mac
sed 's/viewBox="0 0 100 100"/width="1024" height="1024" viewBox="-12.14 -12.14 124.28 124.28"/' ../web/public/icon.svg >"$WORK/icon.svg"
sips -s format png "$WORK/icon.svg" --out "$WORK/icon.png" >/dev/null
for n in 16 32 128 256 512; do
  sips -z $n $n "$WORK/icon.png" --out "$WORK/icon.iconset/icon_${n}x$n.png" >/dev/null
  sips -z $((n * 2)) $((n * 2)) "$WORK/icon.png" --out "$WORK/icon.iconset/icon_${n}x$n@2x.png" >/dev/null
done
iconutil -c icns "$WORK/icon.iconset" -o "$RES/icon.icns"

cat >"$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Age of Tyrants</string>
  <key>CFBundleExecutable</key><string>Age of Tyrants</string>
  <key>CFBundleIdentifier</key><string>$ID</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.strategy-games</string>
  <key>LSMinimumSystemVersion</key><string>15.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSLocalNetworkUsageDescription</key><string>To play with friends on a server in your own network.</string>
</dict>
</plist>
PLIST
plutil -lint -s "$APP/Contents/Info.plist"

if [[ "$SIGN" == - ]]; then
  codesign --force --sign - "$APP"
else
  codesign --force --options runtime --timestamp --sign "$SIGN" "$APP"
fi
codesign --verify --strict "$APP"
rm -rf "target/Age of Tyrants.app"
mv "$APP" target/
echo "Made apps/desktop/target/Age of Tyrants.app"
