"""What is written about every dish, and its photographs.

dishes.json describes the dishes raised as one skin. The folder that PLANS names holds one file for each
dish built in whole pieces; tools/dish3d writes it. A dish that is in both is built from that folder.
"""
import json
import os
from pathlib import Path

HERE = Path(__file__).parent


def dishes():
    found = json.loads((HERE / "dishes.json").read_text())
    if "PLANS" in os.environ:
        for file in sorted(Path(os.environ["PLANS"]).glob("*.json")):
            found[file.stem] = json.loads(file.read_text())
    return found


def photo(folder, name, shot):
    """A photograph of the menu: 2 is taken from straight above, 3 is close. None if the dish has no such one."""
    slug = name.replace("_", "-")
    return next((file for kind in ("webp", "avif") if (file := Path(folder) / f"{slug}-{shot}.{kind}").exists()), None)


def digest(folder, name, shot):
    """The photograph's own number in pictures.json. The app shows a dish in 3D only while it is the same."""
    kept = json.loads((Path(folder) / "pictures.json").read_text())
    return next(one["from"] for one in kept[name] if one["shot"] == shot)
