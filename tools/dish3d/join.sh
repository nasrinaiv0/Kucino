#!/bin/bash
# join.sh [dish...]: puts packed dishes into the app, all that are ready if none is named.
# The only step that writes files which hold entries of several dishes. One person runs it, on the branch where
# the work of all builders comes together, and never two at the same time. Builders do not run it.
set -uo pipefail
. "$(dirname "$0")/env.sh"
if [ $# -eq 0 ]; then for f in tools/dish3d/ready/*.json; do [ -f "$f" ] && set -- "$@" "$(basename "$f" .json)"; done; fi
[ $# -gt 0 ] || stop "No dish is ready"
for D in "$@"; do known "$D"; [ -f "tools/dish3d/ready/$D.json" ] || stop "$D is not ready. Run pack.sh on it first"; done
node tools/dish3d/join.ts "$@" || stop "Nothing was joined"
echo "--- checks"
node --test --test-reporter=dot tests/unit/plates.test.ts tests/unit/dish3d.test.ts || stop "A check failed"
git status --short -- content tools/dish3d
echo "Now write the entry in docs/engineering/change-log.md, run npm run build && npm run check, and commit all of this together."
