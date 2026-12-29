#!/bin/bash
# pack.sh <dish>: the last model of make.sh -> forge -> tools/dish3d/ready (full, light, still picture, entry), then the checks.
# Pack only a dish that somebody else has judged good enough (METHOD.md). join.sh puts it into the app later.
set -uo pipefail
. "$(dirname "$0")/env.sh"; known "${1:-}"; ready
D=$1; BODY=tools/dish3d/bodies/$D.json; MODEL=$WORK/made/$D.glb
[ -f "$MODEL" ] && [ -f "$WORK/one/$D.jpg" ] || stop "Make the dish first: bash tools/dish3d/make.sh $D"
[ ! "$BODY" -nt "$MODEL" ] || stop "The bodies file changed after the model was made. Run make.sh once more and look at the sheet."
! grep -q '"draft": true' "$BODY" || stop "This is only a draft. Name its pieces and take \"draft\" away first."
line "$0" "$@"
READY=tools/dish3d/ready; BOX=$WORK/box/$D; rm -rf "$BOX"; mkdir -p "$BOX" "$READY"
PLATED=$BOX node tools/plated.ts "$WORK/made" "$D" || stop "Nothing was packed"
mv "$BOX/$D.glb" "$BOX/$D-lite.glb" "$BOX/$D.webp" "$READY/" || stop "Nothing was packed"
node -e 'const [from, to, dish] = process.argv.slice(1), fs = require("node:fs")
fs.writeFileSync(to, JSON.stringify(JSON.parse(fs.readFileSync(from, "utf8"))[dish], null, 1) + "\n")' "$BOX/plates.json" "$READY/$D.json" "$D" || stop "No entry was written"
rm -rf "$BOX"
node tools/dish3d/beside.ts "$D" || exit 6
echo "--- checks"
node tools/dish3d/join.ts --check "$D" || stop "A check failed"
node --test --test-reporter=dot tests/unit/dish3d.test.ts tests/unit/slim.test.ts || stop "A check failed"
git status --short -- tools/dish3d
echo "Checked: the files of $D belong together. Still to run before a pull request: npm run typecheck, npm run lint, npm test"
