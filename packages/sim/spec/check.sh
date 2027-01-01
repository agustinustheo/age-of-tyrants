#!/usr/bin/env bash
# Checks the rules of who is beaten and how a battle ends with TLA+. Needs Java 11 or newer (JAVA names another one).
# First the rules of the game, which have to hold. Then each mistake that was once in them, which has to be found.
set -euo pipefail
cd "$(dirname "$0")"
java=${JAVA:-java}
url=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar
sum=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88
jar=${TLA_TOOLS:-${TMPDIR:-/tmp}/tla2tools-1.7.4.jar}
[[ -f $jar ]] || curl -fsSL --retry 3 -o "$jar" "$url"
echo "$sum  $jar" | shasum -a 256 -c - >/dev/null || { echo "$jar is not the file it should be." >&2; exit 1; }

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
bad=0

# run <name> <model> <what to change in its .cfg>
run() {
  mkdir "$dir/$1"
  cp "$2.tla" "$dir/$1"
  sed "$3" "$2.cfg" >"$dir/$1/$2.cfg"
  (cd "$dir/$1" && "$java" -Djava.io.tmpdir="$dir/$1" -Xmx1500m -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 2 "$2.tla" >log 2>&1) || true
}
holds() {
  if grep -q 'No error has been found' "$dir/$1/log"; then
    echo "holds   $1: $(grep -Eo '[0-9,]+ distinct states found' "$dir/$1/log" | tail -1)"
  else
    echo "BROKEN  $1"; grep -vE '^(Parsing|Semantic|Starting)' "$dir/$1/log" | head -60; bad=1
  fi
}
# finds <name> <invariant>, or <name> AlwaysEnds: that is no invariant, and TLC does not say its name
finds() {
  local says="Invariant $2 is violated"
  [[ $2 == AlwaysEnds ]] && says='Temporal properties were violated'
  if grep -q "$says" "$dir/$1/log"; then
    echo "found   $1: $2"
  else
    echo "MISSED  $1: $2"; tail -20 "$dir/$1/log"; bad=1
  fi
}

run kingdom Kingdom '' &
run battle Battle '' &
run hunt Hunt '' &
wait
holds kingdom
holds battle
holds hunt

run camps Kingdom 's/"paid"/"old"/' &
run no-housing Kingdom 's/"paid"/"trains"/' &
run no-money Kingdom 's/"paid"/"housed"/' &
run wood-twice Kingdom 's/"paid"/"twice"/' &
wait
run no-town Kingdom 's/"town"/"villagers"/' &
run no-countdown Hunt 's/StandOff = TRUE/StandOff = FALSE/' &
run no-restart Hunt 's/Restarts = TRUE/Restarts = FALSE/' &
run all-fall Battle 's/"spare", //' &
run all-resign Battle 's/"resign", //' &
run connection-lost Battle 's/, "seat"//' &
wait
finds camps NoGhost
finds no-housing NoGhost
finds no-money NoGhost
finds wood-twice NoGhost
finds no-town Grow
finds no-countdown AlwaysEnds
finds no-restart Shown
finds all-fall Somebody
finds all-resign Somebody
finds connection-lost NoTheft
exit $bad
