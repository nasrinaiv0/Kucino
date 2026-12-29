"""draft.py <dish>: a first bodies file from the numbered outlines, marked `draft`. No names, only guesses.

It exists so that a new dish can be built and seen once. The builder then says what each piece is.
"""
import sys

import cv2
import numpy as np

from here import HOME, WORK, outlines, read, write

import edge  # noqa: E402  (of tools/plated)


def main(dish):
    plan, masks, folder = read(HOME / f"plans/{dish}.json"), outlines(dish), WORK / "seen" / dish
    lab = cv2.cvtColor(cv2.imread(str(folder / "crop.png")).astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    high = cv2.imread(str(folder / "height.png"), -1) / 65535.
    cm, room = plan["radius"] * 1.04 / 512, edge.food_of(plan)
    total, good = room.sum(), []
    for i, mask in enumerate(masks):
        area = mask.sum()
        if not .0022 * total < area < .5 * total or (mask & room).sum() < .8 * area:
            continue
        line, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        if area / max(cv2.contourArea(cv2.convexHull(max(line, key=len))), 1) < .55:
            continue        # a ragged outline is sauce or shade, not a piece
        small = mask.astype(np.uint8)
        ring = (cv2.dilate(small, np.ones((25, 25))) > 0) & ~(cv2.dilate(small, np.ones((7, 7))) > 0) & room
        if ring.any() and np.median(high[mask]) - np.median(high[ring]) < -.004:
            continue        # it lies lower than what is round it
        good.append((i, mask, area))
    kept = []
    for i, mask, area in good:
        inner = [m for j, m, b in good if j != i and b < .75 * area and (m & mask).sum() > .85 * b]
        if len(inner) > 1 and np.any(inner, 0).sum() > .55 * area:
            continue        # it only gathers others
        host = next((m for j, m, b in good if j != i and b > 1.15 * area and (m & mask).sum() > .72 * area), None)
        if host is not None:
            rest = host & ~mask
            tone = np.median(lab[mask], 0) - np.median(lab[rest], 0) if rest.sum() > 50 else np.zeros(3)
            if np.hypot(*tone[1:]) < 15:
                continue    # a mark on a piece, not a piece
        kept.append((i, mask, area))
    # The same colour gets the same name.
    foods, tones = {}, []
    for i, mask, area in sorted(kept, key=lambda one: -one[2]):
        L, a, b = np.median(lab[mask], 0)
        tone = np.array((L * .5, a * 1.5, b * 1.2))
        away = [np.linalg.norm(one - tone) for one in tones]
        n = int(np.argmin(away)) if away and (min(away) < 11 or len(tones) > 8) else len(tones)
        if n == len(tones):
            tones.append(tone)
        kind = "leaf" if a < -9 and b > 5 else "slab" if area > .05 * total else "lump"
        wide = 2 * cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5).max() * cm
        one = foods.setdefault((n, kind), {"name": f"food{chr(97 + n)}{kind}", "kind": kind, "where": [], "finish": "wet" if kind == "leaf" else "matt"})
        one["where"].append(i)
        if kind == "slab":
            one["high"] = round(float(max(one.get("high", 0), min(.45 * wide, 2.5))), 2)
    write(HOME / f"bodies/{dish}.json", {"draft": True, "vessel": plan["vessel"], "food": plan["food"], "rise": plan["rise"],
                                         "layers": [], "bodies": list(foods.values())})
    print(f"draft: {len(masks)} outlines found, {len(kept)} taken as pieces of {len(foods)} foods. Now look at parts.jpg, "
          f"name them in tools/dish3d/bodies/{dish}.json and take `draft` away")


main(sys.argv[1])
