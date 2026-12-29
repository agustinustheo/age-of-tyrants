#!/usr/bin/env bash
# Runs the pinned Blood 0.0.23 compiler inside apps/desktop/ with serialized store access.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VER="0.0.23"

resolve_blood() {
  if [[ -n "${BLOOD_BIN:-}" && -x "${BLOOD_BIN}" ]]; then
    printf '%s\n' "$BLOOD_BIN"
    return 0
  fi
  for candidate in \
    "$ROOT/.toolchain/blood-${VER}/bin/blood" \
    "$HOME/.blood/toolchains/v${VER}/bin/blood" \
    "$HOME/.blood/bin/blood" \
    "$HOME/.local/blood/blood" \
    "/Users/theo/Projects/bloodshot/.toolchain/blood-${VER}-f3fc22cb0/bin/blood"
  do
    if [[ -x "$candidate" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  if command -v blood >/dev/null 2>&1; then
    command -v blood
    return 0
  fi
  echo "blood.sh: Blood ${VER} not found. Run ./apps/desktop/scripts/setup.sh first." >&2
  exit 1
}

BIN="$(resolve_blood)"
BIN_DIR="$(cd "$(dirname "$BIN")" && pwd)"
if [[ -z "${BLOOD_STD_STORE:-}" && -s "$BIN_DIR/std-store/sysroot.k2" ]]; then
  export BLOOD_STD_STORE="$BIN_DIR/std-store"
fi

mkdir -p "$ROOT/target"
LOCK="$ROOT/target/.compiler.lock"
cd "$ROOT"

if [[ "$(uname -s)" == "Darwin" ]] && command -v lockf >/dev/null 2>&1; then
  exec lockf "$LOCK" "$BIN" "$@"
elif command -v flock >/dev/null 2>&1; then
  exec flock "$LOCK" "$BIN" "$@"
else
  exec "$BIN" "$@"
fi
