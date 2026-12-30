#!/usr/bin/env bash
# Makes the download for Macs: apps/desktop/target/Age-of-Tyrants-Blood-<version>-macos-arm64.dmg, signed, and checked by Apple.
# It needs SIGN, the name of a Developer ID certificate, and two files: APPLE_ID_FILE with the email of the Apple Account, and
# APPLE_PASSWORD_FILE with an app-specific password of it. TEAM is the ten letters at the end of the certificate.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SIGN:?}" "${APPLE_ID_FILE:?}" "${APPLE_PASSWORD_FILE:?}"
TEAM="${TEAM:-$(sed -n 's/.*(\([A-Z0-9]\{10\}\))$/\1/p' <<<"$SIGN")}"
OUT="target/Age-of-Tyrants-Blood-$(<version)-macos-arm64.dmg"
APP="target/Age of Tyrants.app"
./scripts/app.sh

WORK="$(mktemp -d "${TMPDIR:-/tmp}/tyrants-dmg.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
check() { # sends a file to Apple, and waits for the answer
  xcrun notarytool submit "$1" --apple-id "$(<"$APPLE_ID_FILE")" --password "$(<"$APPLE_PASSWORD_FILE")" --team-id "$TEAM" --wait --timeout 30m --no-progress | tee "$WORK/said"
  grep -q 'status: Accepted' "$WORK/said"
}
ditto -c -k --keepParent "$APP" "$WORK/app.zip"
check "$WORK/app.zip"
xcrun stapler staple -q "$APP"

mkdir "$WORK/disk"
ditto "$APP" "$WORK/disk/Age of Tyrants.app"
ln -s /Applications "$WORK/disk/Applications"
rm -f "$OUT"
hdiutil create -quiet -volname "Age of Tyrants" -srcfolder "$WORK/disk" -fs HFS+ -format UDZO "$OUT"
codesign --timestamp --sign "$SIGN" "$OUT"
check "$OUT"
xcrun stapler staple -q "$OUT"
spctl --assess --type exec -v "$APP"
spctl --assess --type open --context context:primary-signature -v "$OUT"
echo "Made apps/desktop/$OUT"
