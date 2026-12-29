"""Builds dishes in 3D from the photographs of the menu, one layer on the other.

    python -B tools/plated/make.py --seen <folder from see.py> --out <folder> [tonkotsu_ramen ...]

1. The vessel is turned from its profile. Inside it wears its photograph, outside its own glaze.
2. The bed (soup, rice, sauce, small things) is raised from the measured height of the photograph.
3. Each large piece becomes a solid of its own that lies in the bed.
Some dishes are laid out piece by piece instead; what dishes.json says of a dish decides (`WAYS`).
Light, shadow and carry-through are added afterwards by the C++ forge (tools/forge.ts plated).
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cooked")]
from model import Glb, join  # noqa: E402
import menu  # noqa: E402
import raised  # noqa: E402
import served  # noqa: E402
import setting  # noqa: E402
import spreads  # noqa: E402
import wares  # noqa: E402

QUALITY = 86
# The word in dishes.json that asks for a way of building, and that way. Without any the dish is raised.
WAYS = {"set": setting.lay, "over": spreads.lay, "rect": served.lay}


def build(name, plan, seen, out, maps=False):
    way = next((made for word, made in WAYS.items() if word in plan), raised.dish)
    # A skin that was laid out flat fits its side, so the viewer has no streaks to hide there.
    laid = way is not raised.dish or any(word in plan for word in ("heap", "blocks", "layers", "bodies"))
    save(name, plan, seen, out, way(name, plan, seen, maps), laid)


def save(name, plan, seen, out, made, laid):
    """Writes the parts of a dish, each given as its node, its material's name, its surface and its look."""
    parts, looks = {}, {}
    for node, material, surface, look in made:
        parts.setdefault((node, material), []).append(surface)
        looks[material] = look
    model = Glb(name, QUALITY)
    count = 0
    for (node, material), found in parts.items():
        one = join(found) if len(found) > 1 else found[0]
        count += len(one.indices)
        model.emit(node, material, looks[material], one, np.ones(len(one.pos)))
    for material in model.doc["materials"] if laid else ():
        called = material["name"]
        if called.startswith("Pictured") and not called.startswith(("Pictured bed", "Pictured soup")):
            material["extras"] = {"laid": 1} | ({"clear": 1} if called.endswith(" clear") else {})
    if wares.shines(plan.get("metal")):
        for material in model.doc["materials"]:
            if material["name"].startswith("Glazed"):
                material["extras"] = {"metal": wares.marks(plan["metal"])}
    for material in model.doc["materials"]:
        if material["name"].startswith("Worked metal "):       # A handle, a rivet, a skewer.
            material["extras"] = {"metal": json.loads(material["name"][material["name"].index("["):])}
    # Kept with the model, for the camera and for whoever asks which photograph this is.
    model.doc["asset"]["extras"] = dict(photo=(seen / "photo.txt").read_text(), yaw=plan.get("yaw", 0),
                                        air=plan.get("air"))
    out.mkdir(parents=True, exist_ok=True)
    model.write(out / f"{name}.glb")
    print(name, count, "triangles", flush=True)


if __name__ == "__main__":
    words = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    words.add_argument("names", nargs="*")
    words.add_argument("--seen", type=Path, required=True)
    words.add_argument("--out", type=Path, required=True)
    words.add_argument("--maps", action="store_true", help="also write the maps beside the photograph")
    given = words.parse_args()
    dishes = menu.dishes()
    for name in given.names or dishes:
        build(name, dishes[name], given.seen / name, given.out, given.maps)
