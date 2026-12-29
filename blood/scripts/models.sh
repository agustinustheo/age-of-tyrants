#!/usr/bin/env bash
# Makes blood/target/models.bin: the 3D models and their paint, out of packages/models. The client draws them.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p blood/target
# base64, because the command may run on another machine that only sends its text back
pnpm --silent --filter @tyrants/models exec sh -c 'node test/export.ts | base64' | base64 -d >blood/target/models.bin.new
mv blood/target/models.bin.new blood/target/models.bin
