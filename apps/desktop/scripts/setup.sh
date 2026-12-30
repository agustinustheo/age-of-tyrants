#!/usr/bin/env bash
# Reproducible setup for the pinned Blood 0.0.23 toolchain (no binaries checked into git).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VER="0.0.23"
TAG="v${VER}"
REPO="${BLOOD_TOOLCHAIN_REPO:-anomalyco/blood}"
DEST="$ROOT/.toolchain/blood-${VER}"

BIN_NAME="blood"
ARCHIVE_EXT="tar.gz"
case "$(uname -sm)" in
  "Darwin arm64")
    HOST="macos-arm64"
    EXPECTED_SHA256="f211878a859e2c230a952092a10b07979783afc18d68ab321f4ea927c3e34355"
    ;;
  "Linux x86_64")
    HOST="linux-x86_64"
    EXPECTED_SHA256="22bc7b4896607dfc0d69dab91db54416b94367b81646e77d12054f682866ec9a"
    ;;
  "Linux aarch64")
    HOST="linux-arm64"
    EXPECTED_SHA256="d91624e00ac7560d213b17b6e0e44bd147710971a15a4fbd6985bf6efb506d7e"
    ;;
  "MINGW64_NT-"*" x86_64") # Git Bash on Windows
    HOST="windows-x86_64"
    EXPECTED_SHA256="5db3eb5c56217271f373b0000e5e6f8943a2eb22bf043af9d9da8aa95a2869dc"
    ARCHIVE_EXT="zip"
    DEST="$HOME/.blood/toolchains/v${VER}" # some names in it are so long that a path may not be
    ;;
  *)
    printf 'setup.sh: unsupported host %s\n' "$(uname -sm)" >&2
    exit 1
    ;;
esac

# The packages that package.lock names. A computer that has them already does nothing here.
fetch() { "$ROOT/scripts/blood.sh" pkg fetch; }

if [[ -n "${BLOOD_BIN:-}" && -x "${BLOOD_BIN}" ]]; then
  printf 'Using BLOOD_BIN=%s\n' "$BLOOD_BIN" >&2
  fetch
  exit 0
fi

if [[ -x "$DEST/bin/$BIN_NAME" ]]; then
  printf 'Blood %s already installed at %s\n' "$VER" "$DEST" >&2
  fetch
  exit 0
fi

# Check common local pre-installed locations first (zero download when present).
for candidate in \
  "$HOME/.blood/toolchains/v${VER}/bin" \
  "$HOME/.blood/bin" \
  "$HOME/.local/blood" \
  "/Users/theo/Projects/bloodshot/.toolchain/blood-${VER}-f3fc22cb0/bin"
do
  if [[ -x "$candidate/$BIN_NAME" && -s "$candidate/std-store/sysroot.k2" ]]; then
    if "$candidate/$BIN_NAME" --version 2>/dev/null | grep -q "blood ${VER}"; then
      printf 'Found existing Blood %s toolchain at %s\n' "$VER" "$candidate" >&2
      fetch
      exit 0
    fi
  fi
done

mkdir -p "$(dirname "$DEST")"
TMP_DL="$(mktemp -d "$(dirname "$DEST")/new.XXXXXX")"
trap 'rm -rf "$TMP_DL"' EXIT

ARCHIVE="blood-${VER}-${HOST}.${ARCHIVE_EXT}"
URL="https://github.com/${REPO}/releases/download/${TAG}/${ARCHIVE}"
printf 'Downloading %s from %s...\n' "$ARCHIVE" "$URL" >&2
curl -fsSL --proto '=https' --tlsv1.2 -o "$TMP_DL/$ARCHIVE" "$URL"

if command -v sha256sum >/dev/null 2>&1; then
  printf '%s  %s\n' "$EXPECTED_SHA256" "$TMP_DL/$ARCHIVE" | sha256sum -c - >/dev/null
else
  printf '%s  %s\n' "$EXPECTED_SHA256" "$TMP_DL/$ARCHIVE" | shasum -a 256 -c - >/dev/null
fi

mkdir -p "$TMP_DL/extract/bin"
if [[ "$ARCHIVE_EXT" == zip ]]; then
  (cd "$TMP_DL/extract" && "$SYSTEMROOT/System32/tar.exe" -xf "../$ARCHIVE") # has a bin of its own
else
  tar -xzf "$TMP_DL/$ARCHIVE" -C "$TMP_DL/extract/bin"
fi
chmod +x "$TMP_DL/extract/bin/$BIN_NAME"
rm -rf "$DEST"
mv "$TMP_DL/extract" "$DEST"
printf 'Installed Blood %s to %s\n' "$VER" "$DEST" >&2
fetch
