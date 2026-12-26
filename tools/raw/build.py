"""Rebuild some or all of the isolated recipe demo's source ingredient meshes."""

import argparse
import os
from pathlib import Path

# Blender adds numbers up in a different order on every thread, which moves the last bit of a
# vertex. One core, chosen before Blender loads, makes each food come out the same every time.
if hasattr(os, "sched_setaffinity"):
    _cores = sorted(os.sched_getaffinity(0))
    os.sched_setaffinity(0, {_cores[int(os.environ.get("KUCINO_CORE", "0")) % len(_cores)]})

from adobo import bay, chicken, garlic, pepper, rice
from aglio import peperoncino, spaghetti
from dessert_pantry import DESSERT_PANTRY
from greens import GREENS
from halo import HALO
from kitchen import LIQUIDS, pour
from produce import VEGETABLES
from proteins import PROTEINS
from roots import ROOTS
from seasonings import SEASONINGS
from studio import Model

RECIPES = dict.fromkeys(LIQUIDS, pour)
RECIPES.update(DESSERT_PANTRY)
RECIPES.update(spaghetti=spaghetti, peperoncino=peperoncino)
RECIPES.update(HALO)
RECIPES.update(PROTEINS)
RECIPES.update(SEASONINGS)
RECIPES.update(GREENS)
RECIPES.update(ROOTS)
RECIPES.update(VEGETABLES)
RECIPES.update(chicken=chicken, garlic=garlic, pepper=pepper, rice=rice, bay=bay)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("models", nargs="*", metavar="ingredient")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[2] / "content/raw")
    parser.add_argument("--seed", type=int, default=27)
    parser.add_argument("--bare", action="store_true", help="leave out baked shade, for tools/forge.ts")
    args = parser.parse_args()
    models = args.models or list(RECIPES)
    for name in models:
        if name not in RECIPES:
            parser.error(f"Unknown ingredient {name!r}")
    args.out.mkdir(exist_ok=True, parents=True)
    for name in models:
        model = Model(name, args.seed + int.from_bytes(name.encode(), "little"), args.bare)
        width = RECIPES[name](model)
        model.write(args.out / f"{name}.glb", width)


if __name__ == "__main__":
    main()
