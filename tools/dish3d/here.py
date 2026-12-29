"""Where everything lies: what is kept in the repository, and what is made in .cache/dish3d."""
import json
import sys
from pathlib import Path

HOME = Path(__file__).resolve().parent
ROOT = HOME.parents[1]
WORK = ROOT / ".cache/dish3d"
MENU = ROOT / "content/menu"
sys.path[:0] = [str(ROOT / "tools/plated"), str(ROOT / "tools/cooked")]


def read(path, other=None):
    return json.loads(Path(path).read_text()) if Path(path).exists() else other


def write(path, value):
    """One line for each key, and one for each piece, so a change is easy to read."""
    text = lambda v: json.dumps(v, ensure_ascii=False)
    if isinstance(value, dict):
        rows = lambda v: "[\n" + ",\n".join(f"  {text(one)}" for one in v) + "\n ]"
        value = "{\n" + ",\n".join(f" {text(k)}: {rows(v) if k == 'bodies' and v else text(v)}" for k, v in value.items()) + "\n}"
    else:
        value = text(value)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(value + "\n")


def outlines(dish):
    """The numbered pieces of a dish, or None before it was measured."""
    import parts
    folder = WORK / "seen" / dish
    return parts.load(folder) if (folder / "parts.npz").exists() else None


def numbers(place):
    """All part numbers that one entry of `where` uses."""
    if isinstance(place, int):
        return [place]
    if isinstance(place, list):
        return [n for one in place for n in numbers(one)]
    return numbers(place.get("parts", [])) + numbers(place.get("less", [])) if isinstance(place, dict) else []


def used(dish):
    """All part numbers that a bodies file needs."""
    bodies = read(HOME / f"bodies/{dish}.json", {}).get("bodies", [])
    return sorted({n for one in bodies for n in numbers(one.get("where", [])) + numbers(one.get("hollow", {}).get("parts", []))})
