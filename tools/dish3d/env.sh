# What every script here begins with. Not run by itself.
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
export WORK="$PWD/.cache/dish3d" PLANS="$PWD/.cache/dish3d/plans" OMP_NUM_THREADS=2 PYTHONDONTWRITEBYTECODE=1
PYTHON=${DISH3D_PYTHON:-$WORK/venv/bin/python}
mkdir -p "$WORK"/{plans,keys,seen,made,tones,above,one,packed,locks,beside,turn}
stop() { echo "$*" >&2; exit 1; }
if [ -z "${CHROMIUM:-}" ]; then
  for one in /opt/pw-browsers/chromium /usr/bin/chromium /usr/bin/chromium-browser /usr/bin/google-chrome; do
    if [ -f "$one" ] && [ -x "$one" ]; then export CHROMIUM="$one"; break; fi
  done
fi
ready() {
  [ -x "$PYTHON" ] && [ -f "$WORK/eyes/depth.onnx" ] || stop "Not set up yet. Run: bash tools/dish3d/setup.sh"
  node -e 'process.exit(+process.versions.node.split(".")[0] === 24 ? 0 : 1)' || stop "Needs Node 24, found $(node --version)"
}
known() { [[ "${1:-}" =~ ^[a-z]+(_[a-z]+)*$ ]] || stop "Name one dish, written as in content/menu/dishes.json: fabada_asturiana"; }
# In line: runs the script again, at most two heavy runs at once, and only with enough free memory.
line() { [ -n "${IN_LINE:-}" ] || exec env IN_LINE=1 nice -n 5 bash tools/dish3d/line.sh bash "$@"; }
