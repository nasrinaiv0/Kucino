#!/bin/bash
# line.sh <command...>: waits for one of two places and for free memory, then runs. One run needs about 4 GB.
LOCKS=${WORK:-$PWD/.cache/dish3d}/locks; mkdir -p "$LOCKS"
NEED=4500000   # KB
[ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -gt $NEED ] || { echo "This computer has too little memory: one run needs about 4 GB." >&2; exit 1; }
said=
while :; do
  for place in 1 2; do
    exec 9>"$LOCKS/$place"
    if flock -n 9; then
      if [ "$(awk '/MemAvailable/{print $2}' /proc/meminfo)" -gt $NEED ]; then "$@" 9>&-; exit $?; fi
      flock -u 9
    fi
  done
  [ -n "$said" ] || echo "waiting: two runs are going on, or less than 4.5 GB of memory is free" >&2; said=1
  sleep 2
done
