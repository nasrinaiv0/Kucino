#!/bin/bash
# make.sh <dish>: photograph -> outlines and heights -> Blender -> C++ forge -> Three.js sheet .cache/dish3d/one/<dish>.jpg
# A dish without a plan is measured from nothing, and gets a first draft of its bodies file.
set -uo pipefail
. "$(dirname "$0")/env.sh"; known "${1:-}"; ready; line "$0" "$@"
D=$1; P() { nice -n 5 "$PYTHON" -B "$@"; }; H=tools/dish3d
if [ ! -f $H/plans/$D.json ]; then P $H/rim.py $D || stop "The vessel was not measured"; fi

plan() {   # Puts the plan together, and looks at the photograph again if what that depends on has changed.
  local said; said=$(P $H/plan.py $D) || exit 3
  if [ "${said##*$'\n'}" = measure ]; then
    timeout 1200 "$PYTHON" -B tools/plated/see.py --models "$WORK/eyes" --out "$WORK/seen" $D || stop "The photograph was not measured"
    P $H/places.py $D || exit 4
    mv "$WORK/keys/$D.next" "$WORK/keys/$D.json"
    said=$(P $H/plan.py $D) || exit 3
  fi
  [ -z "$said" ] || echo "$said"
  case "$said" in *"there is no part"*) stop "Nothing was built. Look at $WORK/seen/$D/parts.jpg and correct the numbers in $H/bodies/$D.json";; esac
  [ ! -f $H/bodies/$D.json ] || P $H/places.py $D keep
}
build() {  # $1 is 1 for a quick run that only measures the colours
  rm -f "$WORK/made/$D.glb" "$WORK/one/$D.jpg" "$WORK/one/$D.views.jpg"
  timeout 900 "$PYTHON" -B tools/plated/make.py --seen "$WORK/seen" --out "$WORK/made" $D 2>&1 | grep -v "^$\|glTF\|Saved" | tail -15
  [ -f "$WORK/made/$D.glb" ] || stop "Blender made no model"
  QUICK=$1 SOFT=$([ -n "$1" ] && echo 8 || echo 16) timeout 1200 node $H/look.ts $D || stop "No sheet was drawn"
  QUICK=$1 P $H/fit.py $D && P $H/tones.py $D
}
plan
if [ ! -f $H/bodies/$D.json ]; then P $H/draft.py $D || stop "No draft was written"; plan; fi
[ -z "${SEE:-}" ] || { echo "outlines: $WORK/seen/$D/parts.jpg"; exit 0; }
if [ ! -f "$WORK/tones/$D.json" ]; then echo "first a quick run that measures the colours"; build 1 | grep -i "error\|assert"; plan > /dev/null; fi
build "" || exit 5
# Colours that are still far off are put right in one more run.
if awk '{exit !($1 > .16)}' "$WORK/tones/$D.far"; then echo "the colours were far off, so once more"; plan > /dev/null; build "" || exit 5; fi
rm -f "$WORK/one/$D.views.jpg"
if grep -q '"draft": true' $H/bodies/$D.json; then echo "CHECK $D: this is only a draft. Its pieces have no names yet, and pack.sh will refuse it"; fi
echo "outlines: .cache/dish3d/seen/$D/parts.jpg"
echo "sheet:    .cache/dish3d/one/$D.jpg"
