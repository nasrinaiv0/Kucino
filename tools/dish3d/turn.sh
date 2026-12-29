#!/bin/bash
# turn.sh <dish>                     the dish turned in eight steps, from low and from high: .cache/dish3d/turn/<dish>.jpg
# turn.sh <dish> <turn> <high> <near>  one large picture, for example 90 12 2.4: turn and height in degrees, how close
set -uo pipefail
. "$(dirname "$0")/env.sh"; known "${1:-}"; ready
[ -f "$WORK/packed/$1.glb" ] || stop "Make the dish first: bash tools/dish3d/make.sh $1"
line "$0" "$@"
if [ $# -gt 1 ]; then SOFT=32 node tools/dish3d/look.ts "$@"; else SOFT=8 node tools/dish3d/look.ts "$1" turn; fi
