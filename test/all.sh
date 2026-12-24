#!/bin/sh
# One process per map, side by side. usage: sh test/all.sh [minutes]
cd "$(dirname "$0")/.."; T=$(mktemp -d)
for m in plains river isles dunes fjord; do node test/sim.mjs "${1:-25}" $m > $T/$m 2>&1 & done; wait; cat $T/*; rm -r $T
