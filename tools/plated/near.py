"""Closer looks at parts of one photograph, for what is too small to see well on the whole dish.

`near` in dishes.json names them: a square of the photograph (its middle and half its width, for a
picture 1600 wide), and the outlines to find in it.
"""
import cv2
import numpy as np


def look(photo, plan, folder, crop, height, eyes):
    """Cuts each part out, and measures those that name an outline."""
    from marks import outlined
    for name, one in plan["over"]["near"].items():
        picture = crop(photo, one["circle"], spare=1)
        cv2.imwrite(str(folder / f"near-{name}.png"), picture)
        if "marks" in one:
            cv2.imwrite(str(folder / f"near-{name}-height.png"), (height(picture) * 65535).astype(np.uint16))
            part = {"circle": one["circle"], "over": {"spare": 1, "marks": one["marks"]}}
            np.savez_compressed(folder / f"near-{name}.npz", **outlined(eyes(picture), part))


def looked(folder, plan):
    """Each part as its picture, its height and its outlines."""
    found = {}
    for name, one in plan["over"].get("near", {}).items():
        picture = cv2.imread(str(folder / f"near-{name}.png"))
        high = marks = None
        if "marks" in one:
            high = cv2.imread(str(folder / f"near-{name}-height.png"), cv2.IMREAD_UNCHANGED) / 65535.
            marks = dict(np.load(folder / f"near-{name}.npz"))
        found[name] = picture, high, marks
    return found
