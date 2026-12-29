"""rim.py <dish>: the first look at a new dish. Finds its vessel on the photograph from above and writes plans/<dish>.json.

The vessel is an oval or a rectangle with round corners. Where the edge of the photograph cuts it off, the
oval goes on outside (`beyond`), and see.py closes the rim there with the same vessel a little further round.
What kind of vessel it is, how wide in centimetres and how deep cannot be measured: the builder says it.
"""
import sys

import cv2
import numpy as np
from scipy.optimize import least_squares

from here import HOME, MENU, WORK, read, write

import menu  # noqa: E402  (of tools/plated)
import see  # noqa: E402
from edge import around  # noqa: E402


def filled(line, shape):
    return cv2.fillPoly(np.zeros(shape, np.uint8), [np.asarray(line).round().astype(np.int32)], 1)


def oval_through(spots):
    """The oval that most of these points lie on. Food over the rim lies far off it and hardly counts."""
    spots = spots[:: max(1, len(spots) // 400)]
    (a, b), (one, two), turn = cv2.fitEllipse(spots.astype(np.float32))
    middle, size = spots.mean(0), np.ptp(spots, axis=0).max() / 2
    if not .4 * size < min(one, two) / 2 <= max(one, two) / 2 < 3 * size:
        a, b, one, two, turn = *middle, 2 * size, 2 * size, 0

    def off(v):
        c, s = np.cos(v[4]), np.sin(v[4])
        x, y = (spots - v[:2]).T
        p, q = c * x + s * y, c * y - s * x
        way = np.hypot(p / v[2], q / v[3])
        # Along the normal, about; and a light pull to a round one, for an arc alone does not say how long the rest is.
        far = (way ** 2 - 1) / (2 * np.hypot(p / v[2] ** 2, q / v[3] ** 2) + 1e-9)
        return np.append(far, np.sqrt(len(spots)) * .05 * (v[2] - v[3]))
    got = least_squares(off, (a, b, one / 2, two / 2, np.radians(turn)), loss="soft_l1", f_scale=1.5, x_scale=(size, size, size, size, 1), max_nfev=60).x
    if min(got[2:4]) < 20:
        return None
    return float(got[0]), float(got[1]), float(got[2]), float(got[3]), float(np.degrees(got[4])), 2


def shape_of(seen):
    """How good it is as a vessel, its shape, how well that fits, and how much of its line the photograph cuts off.

    Food that hangs over the rim and the edge of the photograph break the outline, so the line round all of it counts.
    """
    H, W = seen.shape
    seen = cv2.morphologyEx(seen, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    _, lab, stats, _ = cv2.connectedComponentsWithStats(seen)
    if len(stats) < 2:
        return None
    # Food that reaches the edge of the photograph can part a plate in two.
    large = 1 + np.flatnonzero(stats[1:, 4] > .08 * stats[1:, 4].max())
    seen = np.isin(lab, large).astype(np.uint8)
    lines, _ = cv2.findContours(seen, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    hull = cv2.convexHull(np.vstack(lines))
    whole = cv2.fillPoly(np.zeros((H, W), np.uint8), [hull], 1)
    area = whole.sum() / (W * H)
    if not .16 < area < .97:
        return None
    line = max(cv2.findContours(whole, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)
    x, y = line[:, 0].T
    cut = (x < 3) | (x > W - 4) | (y < 3) | (y > H - 4)
    # Between pieces of food the line round all of them runs over nothing. A rim lies on what was seen.
    near = cv2.dilate(seen, np.ones((9, 9), np.uint8)) > 0
    held = near[y, x]
    free = line[~cut & held]
    if len(free) < 80:
        return None
    share, best = float(held[~cut].mean()), None
    for square in (2, 5):
        if square == 2:
            shape = oval_through(free[:, 0].astype(float))
            if shape is None:
                continue
        else:
            (a, b), (long, short), turn = cv2.minAreaRect(line)
            shape = (a, b, long / 2, short / 2, turn, square)
        long, short = max(shape[2:4]), min(shape[2:4])
        if short < .3 * long or long > max(H, W):
            continue
        if shape[2] < shape[3]:
            shape = (*shape[:2], long, short, shape[4] + 90, square)
        guess = filled(around(*shape, count=120), (H, W))
        fits = float((guess & whole).sum() / max((guess | whole).sum(), 1))
        off = np.hypot(shape[0] - W / 2, shape[1] - H / 2) / H
        # A box that is cut off has an unknown side, so a cut line speaks against it. Most plates are nearly round from above.
        edge = cv2.polylines(np.full((H, W), 255, np.uint8), [around(*shape, count=360).round().astype(np.int32)], True, 0)
        close = float((cv2.distanceTransform(edge, cv2.DIST_L2, 5)[free[:, 0, 1], free[:, 0, 0]] < 4).mean())
        good = fits + .22 * min(area, .7) + .2 * share + .3 * close - .12 * off - .12 * (1 - short / long) - .1 * cut.mean()
        good -= .015 + .4 * cut.mean() if square > 2 else 0
        if fits > .9 and (best is None or good > best[0]):
            best = good, shape, fits, float(cut.mean())
    return best


def vessel(photo):
    """x, y, half its length and width, turn, squareness; then how well it fits and how much of its line is cut off."""
    high, wide = photo.shape[:2]
    k = 1024 / max(wide, high)
    small = cv2.resize(photo, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    H, W = small.shape[:2]
    square = np.zeros((1024, 1024, 3), np.uint8)
    square[:H, :W] = small
    eyes, best, reach = see.Pieces(WORK / "eyes", square), (0, None), min(H, W)
    for cx in (.5, .42, .58):
        for cy in (.5, .42, .58):
            middle = (cx * W, cy * H)
            for r in (.36, .42, .3, .47, None):
                spots = [middle]
                if r:
                    ring = [(middle[0] + r * reach * np.cos(a), middle[1] + r * reach * np.sin(a)) for a in np.arange(6) * np.pi / 3]
                    spots += [(float(np.clip(x, 3, W - 4)), float(np.clip(y, 3, H - 4))) for x, y in ring]
                for mask in eyes.ask(spots, [1] * len(spots))[0]:
                    found = shape_of((mask[:H, :W] > 0).astype(np.uint8))
                    if found and found[0] > best[0]:
                        best = found
    if best[1] is None:
        return None
    x, y, long, short, turn, square = best[1]
    return [round(v / k, 1) for v in (x, y, long, short)] + [round(turn % 180, 1), square], best[2], best[3]


def main(dish):
    file = menu.photo(MENU, dish, 2)
    if file is None:
        raise SystemExit(f"{dish} has no photograph from above in content/menu")
    photo = cv2.imread(str(file))
    high, wide = photo.shape[:2]
    plan = {"air": None, "radius": 13, "vessel": "plate", "food": .84, "rise": .3, "wet": .5, "spills": "crumbs", "wide": wide}
    found = vessel(photo)
    if found is None:
        plan["circle"] = [wide / 2, high / 2, .45 * min(wide, high)]
        print(f"CHECK {dish}: no vessel was found. Read the middle and the radius of the rim from the photograph and write "
              f"them as `circle` [x, y, r] into tools/dish3d/plans/{dish}.json, for a picture {wide} wide")
    else:
        (x, y, a, b, turn, square), fits, cut = found
        plan["circle"] = [x, y, max(a, b)]
        if min(a, b) / max(a, b) < .985 or square != 2:
            plan["oval"] = [x, y, a, b, turn, square]
        line = around(x, y, a, b, turn, square, count=180)
        out = max(-line.min(), *(line.max(0) - (wide, high)))
        if out > 2:
            plan["beyond"] = 1
        print(f"vessel: middle {x:.0f} {y:.0f}, half its size {a:.0f} by {b:.0f} of {wide} by {high} pixels, fits {100 * fits:.0f} of 100"
              + (f"; the photograph cuts off {out:.0f} pixels of it, and the rim goes on there" if out > 2 else ""))
    drawn = photo.copy()
    line = around(*plan.get("oval", [*plan["circle"], plan["circle"][2], 0, 2]), count=180)
    pad = int(max(0, -line.min(), *(line.max(0) - (wide, high)))) + 20
    drawn = cv2.copyMakeBorder(drawn, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(190, 190, 190))
    cv2.polylines(drawn, [(line + pad).round().astype(np.int32)], True, (0, 0, 255), 5, cv2.LINE_AA)
    (WORK / "seen" / dish).mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(WORK / "seen" / dish / "vessel.jpg"), drawn, [1, 85])
    write(HOME / f"plans/{dish}.json", plan)


main(sys.argv[1])
