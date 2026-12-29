"""Small round vessels that stand beside a straight-sided one and belong to the dish, such as a dip.

Each is raised from its own part of the photograph, just like a dish of its own. Here
it is given its place on the table, and smaller pictures, because it is small in the picture too.
"""
import cv2
import numpy as np

import raised
import rect

SMALL = 512


def spot(plan, circle):
    """Where the middle of a circle in the photograph lies on the table, in centimetres."""
    wide, deep = plan["size"]
    to = np.float32(((-wide, deep), (wide, deep), (wide, -deep), (-wide, -deep))) / 2
    move = cv2.getPerspectiveTransform(np.float32(plan["rect"]), to)
    x, y = cv2.perspectiveTransform(np.float32([[circle[:2]]]), move)[0, 0]
    a = rect.lean(plan)
    return np.array((x, y)) @ np.array(((np.cos(a), np.sin(a)), (-np.sin(a), np.cos(a))))


def smaller(parts):
    """The same parts with their pictures at half their size. A picture they share is still shared."""
    done = {}
    for *_, look in parts:
        for one in look.texture or ():
            if one is not None and id(one) not in done:
                done[id(one)] = cv2.resize(one, (min(SMALL, one.shape[1]),) * 2, interpolation=cv2.INTER_AREA)
    for *_, look in parts:
        if look.texture:
            look.texture = tuple(None if one is None else done[id(one)] for one in look.texture)
    return parts


def stand(plan, seen, maps, parts):
    """Adds the small vessels and their food to a dish, each at its own place."""
    for one in plan.get("beside", []):
        name = one["name"]
        x, y = spot(plan, one["circle"])
        for node, material, surface, look in smaller(raised.dish(name, one, seen / name, maps)):
            surface.pos = surface.pos + (x, y, 0)
            parts.append((f"{node}_{name.replace(' ', '_')}", f"{material} {name}", surface, look))
    if "middle" in plan:
        # The whole company, not only the main vessel, turns about its middle.
        for _, _, surface, _ in parts:
            surface.pos = surface.pos - (*plan["middle"], 0)
