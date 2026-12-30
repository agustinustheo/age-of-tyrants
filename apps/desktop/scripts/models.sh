#!/usr/bin/env bash
# Makes apps/desktop/target/models.bin: the 3D models and their paint, out of packages/models. The client draws them.
set -euo pipefail
cd "$(dirname "$0")/../../.."
mkdir -p apps/desktop/target
# base64, because the command may run on another machine that only sends its text back
pnpm --silent --filter @tyrants/models exec sh -c 'node test/export.ts | base64' | base64 -d >apps/desktop/target/models.bin.new
mv apps/desktop/target/models.bin.new apps/desktop/target/models.bin
