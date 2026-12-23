"""Run in Blender with --background --factory-startup --threads 2 --python ... -- adobo"""

import argparse
from contextlib import nullcontext
from tempfile import TemporaryDirectory
from pathlib import Path
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

try:
    # Blender installed as a Python package offers mathutils only once bpy is loaded.
    import bpy  # noqa: F401
except ImportError:
    pass

from model import Dish

DISHES = {
    "adobo": "chicken", "sinigang": "stews", "tinola": "stews",
    "kare": "stews", "pancit": "pancit", "halo": "dessert",
    "aglio": "aglio",
    "gelato": "historical", "pears": "historical",
    "sinigang_beef": "stews", "sinigang_chicken": "stews", "sinigang_lamb": "stews",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dishes", nargs="*")
    parser.add_argument("--output", type=Path, default=ROOT / "content" / "cooked")
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--verify", action="store_true",
                        help="Build in temporary storage and compare against --output without modifying it")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if options.samples and options.samples < 8:
        parser.error("Use at least 8 ambient visibility directions, or 0 for previews")
    failures = []
    with (TemporaryDirectory() if options.verify else nullcontext(options.output)) as location:
        directory = Path(location)
        directory.mkdir(exist_ok=True, parents=True)
        for dish in options.dishes or DISHES:
            module = __import__(DISHES[dish])
            model = Dish(dish, 486 + list(DISHES).index(dish))
            getattr(module, dish)(model)
            path = directory / f"{dish}.glb"
            model.export(path, options.samples)
            if options.verify:
                expected = options.output / path.name
                if not expected.is_file() or expected.read_bytes() != path.read_bytes():
                    failures.append(dish)
    if failures:
        raise ValueError("Mismatched cooked model(s) " + ", ".join(failures))
    if options.verify:
        print("All selected cooked models match the reference files.")


if __name__ == "__main__":
    main()
