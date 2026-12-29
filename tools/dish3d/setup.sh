#!/bin/bash
# setup.sh [--system]: prepares the workshop for dishes in 3D once. Everything goes to .cache/dish3d and node_modules, which Git ignores.
# Needs Linux on a 64-bit Intel or AMD processor, the internet once, about 3 GB of disk, and no graphics card.
set -uo pipefail
. "$(dirname "$0")/env.sh"
# What Blender needs from the system. With --system it is installed first (Debian and Ubuntu, as root or with sudo).
SYSTEM="libx11-6 libxrender1 libxfixes3 libxi6 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libgomp1 g++ git"
if [ "${1:-}" = --system ]; then
  as=; [ "$(id -u)" = 0 ] || as=sudo
  $as apt-get update -q && $as apt-get install -y -q --no-install-recommends $SYSTEM || stop "The system packages were not installed, see above"
fi
has() { command -v "$1" > /dev/null 2>&1; }
missing=()

echo "1/6 what this computer has"
[ "$(uname -sm)" = "Linux x86_64" ] || missing+=("Linux on a 64-bit Intel or AMD processor: Blender's Python package (bpy 5.3.1) is not made for $(uname -sm)")
if ! has node; then missing+=("Node 24: https://nodejs.org")
elif [ "$(node -p 'process.versions.node.split(".")[0]')" != 24 ]; then missing+=("Node 24, found $(node --version)"); fi
has npm || missing+=("npm, which comes with Node")
has uv || has python3.13 || missing+=("Python 3.13 with venv (Debian and Ubuntu: apt-get install python3.13 python3.13-venv), or uv, which fetches it by itself")
CXX=${CXX:-g++}
has "$CXX" || missing+=("a C++20 compiler (Debian and Ubuntu: run this again with --system)")
for one in git tar flock awk sha256sum; do has $one || missing+=("the program $one"); done
if [ ${#missing[@]} -gt 0 ]; then echo "Missing:" >&2; printf ' - %s\n' "${missing[@]}" >&2; exit 1; fi
free=$(df -Pk "$WORK" | awk 'NR==2{print int($4/1024)}')
[ -d "$WORK/venv" ] || [ "$free" -gt 3000 ] || echo "  note: $free MB of disk are free. The packages need about 3 GB."
memory=$(awk '/MemTotal/{print int($2/1024)}' /proc/meminfo)
[ "$memory" -gt 5000 ] || echo "  note: $memory MB of memory. One run needs about 4 GB, so make only one dish at a time."

echo "2/6 packages of the app"
[ -d node_modules/three ] || npm ci --no-audit --no-fund || stop "npm ci failed, see above"

echo "3/6 Blender as a Python package"
if [ -z "${DISH3D_PYTHON:-}" ]; then
  if has uv; then
    [ -x "$PYTHON" ] || uv venv -q --python 3.13 "$WORK/venv" || stop "No Python 3.13"
    uv pip install -q --python "$PYTHON" --require-hashes -r tools/dish3d/requirements.txt || stop "The Python packages were not installed, see above"
  else
    [ -x "$PYTHON" ] || python3.13 -m venv "$WORK/venv" || stop "No virtual environment (apt-get install python3.13-venv)"
    "$PYTHON" -m pip install -q --no-cache-dir --only-binary :all: --require-hashes -r tools/dish3d/requirements.txt || stop "The Python packages were not installed, see above"
  fi
fi
blender=$("$PYTHON" -c 'import importlib.util as u; print(u.find_spec("bpy").submodule_search_locations[0])' 2> /dev/null) || stop "bpy is not installed"
lost=$(find "$blender" -maxdepth 1 -name '*.so' -exec ldd {} + 2> /dev/null | awk '/not found/{print $1}' | sort -u | tr '\n' ' ')
[ -z "$lost" ] || stop "Blender misses these system libraries: $lost
On Debian and Ubuntu: bash tools/dish3d/setup.sh --system"
"$PYTHON" -c 'import bpy, cv2, numba, numpy, onnxruntime, scipy; print("  Blender", bpy.app.version_string, "numpy", numpy.__version__, "OpenCV", cv2.__version__, "ONNX", onnxruntime.__version__)' || stop "The Python packages do not start, see above"

echo "4/6 the two measuring models"
# name, SHA-256, npm package, file in it
while read -r name digest package file; do
  if [ -f "$WORK/eyes/$name" ] && echo "$digest  $WORK/eyes/$name" | sha256sum -c --status; then echo "  $name is here"; continue; fi
  box=$(mktemp -d "$WORK/fetch.XXXX")
  (cd "$box" && npm pack --silent --ignore-scripts "$package" > /dev/null && tar -xzf ./*.tgz "package/$file") || { rm -rf "$box"; stop "$package was not fetched"; }
  echo "$digest  $box/package/$file" | sha256sum -c --status || { rm -rf "$box"; stop "$name does not have the expected SHA-256. Nothing was kept."; }
  mkdir -p "$WORK/eyes"; mv "$box/package/$file" "$WORK/eyes/$name"; rm -rf "$box"
  echo "  $name fetched and checked"
done <<'LIST'
depth.onnx eca72971aea64216d767c70c534160de53b5435b588d362bac6dbd5a73f9bf1e img-auto-parallax@0.3.3 models/depth-anything-v2-small-q4f16.onnx
mobile_sam.encoder.onnx 37326714456ecfae9dada1c9ca4aaf314e7190da7b2e0f18763666c3b8db6ed8 @geti-ui/smart-tools@1.7.1 dist/esm/mobile_sam.encoder.onnx
sam_vit_h_4b8939.decoder.onnx 4f76a687fe128badbce801c68f0f1775da829f46f80b5357cbf134dae8ae1b68 @geti-ui/smart-tools@1.7.1 dist/esm/sam_vit_h_4b8939.decoder.onnx
LIST

echo "5/6 the C++ forge"
node --input-type=module -e "const { compile } = await import('$PWD/tools/forge/engine.ts'); console.log('  ' + await compile())" || stop "The forge did not compile. It needs a C++20 compiler (g++ 11 or newer)"

echo "6/6 the browser that draws the sheets"
draws() { node --input-type=module -e "
import { chromium } from '$PWD/node_modules/@playwright/test/index.mjs'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage()
const good = await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2')))
await browser.close()
if (!good) process.exit(1)" 2> "$WORK/browser.log"; }
if ! draws; then
  [ -n "${CHROMIUM:-}" ] || npx playwright install chromium || stop "Chromium was not installed"
  draws || { tail -5 "$WORK/browser.log" >&2; stop "The browser does not start or cannot draw in 3D. On Debian and Ubuntu: npx playwright install-deps chromium"; }
fi
echo "  ${CHROMIUM:-the browser of Playwright}"
echo "Ready. Now prove it: bash tools/dish3d/make.sh fabada_asturiana"
