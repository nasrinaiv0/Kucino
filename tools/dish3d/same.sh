#!/bin/bash
# same.sh [--against <commit>] [dish...]: do dishes still build byte for byte the same after a change of the builder or the forge?
# Builds each dish twice from the same measurements, once with the code of the commit (HEAD if left out) and once
# with the code as it is now, and compares the model from Blender and the one from the forge.
# Without names it takes every dish that was measured on this computer.
set -uo pipefail
. "$(dirname "$0")/env.sh"; ready; line "$0" "$@"
REF=HEAD; [ "${1:-}" != --against ] || { REF=$2; shift 2; }
OLD=$WORK/same/old; rm -rf "$WORK/same"; mkdir -p "$OLD" "$WORK/same"/{a,b}
git archive "$REF" tools apps/mobile packages package.json | tar -x -C "$OLD" || stop "No such commit: $REF"
[ -f "$OLD/tools/dish3d/same.ts" ] || stop "$REF is older than tools/dish3d and cannot be compared"
ln -s "$(realpath node_modules)" "$OLD/node_modules"
if [ $# -eq 0 ]; then for f in "$WORK"/seen/*/crop.png; do set -- "$@" "$(basename "$(dirname "$f")")"; done; fi
bad=0
for D in "$@"; do
  known "$D"; [ -f "$WORK/plans/$D.json" ] || stop "$D was not made here yet"
  (cd "$OLD" && "$PYTHON" -B tools/plated/make.py --seen "$WORK/seen" --out "$WORK/same/a" "$D" > /dev/null 2>&1)
  "$PYTHON" -B tools/plated/make.py --seen "$WORK/seen" --out "$WORK/same/b" "$D" > /dev/null 2>&1
  a=$(cd "$OLD" && node tools/dish3d/same.ts "$WORK/same/a/$D.glb"); b=$(node tools/dish3d/same.ts "$WORK/same/b/$D.glb")
  if [ -n "$a" ] && [ "$a" = "$b" ]; then echo "same       $D  $a"; else echo "DIFFERENT  $D  before ${a:-no model}  now ${b:-no model}"; bad=1; fi
  rm -f "$WORK"/same/{a,b}/"$D.glb"
done
rm -rf "$WORK/same"; exit $bad
