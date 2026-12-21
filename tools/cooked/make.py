"""Run in Blender with --background --factory-startup --threads 2 --python ... -- adobo"""

import argparse
from pathlib import Path
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))

from model import Dish

DISHES = {
    "adobo": "chicken", "sinigang": "stews", "tinola": "stews",
    "kare": "stews", "pancit": "pancit", "halo": "dessert",
    "aglio": "aglio",
    "gelato": "historical", "pears": "historical",
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("dishes", nargs="*")
    parser.add_argument("--output", type=Path, default=ROOT / "content" / "cooked")
    parser.add_argument("--samples", type=int, default=64)
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if options.samples and options.samples < 8:
        parser.error("Use at least 8 ambient visibility directions, or 0 for previews")
    options.output.mkdir(exist_ok=True, parents=True)
    for dish in options.dishes or DISHES:
        module = __import__(DISHES[dish])
        model = Dish(dish, 486 + list(DISHES).index(dish))
        getattr(module, dish)(model)
        model.export(options.output / f"{dish}.glb", options.samples)


if __name__ == "__main__":
    main()
