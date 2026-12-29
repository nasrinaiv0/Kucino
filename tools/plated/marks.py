"""The outlines of the parts of a dish that `over` in dishes.json names in `marks`.

Places are given on the photograph 1600 wide, like the circle of the dish.
"""
import cv2
import numpy as np

SIZE = 1024


def onto(plan, spots):
    """Places on the photograph as places on the crop."""
    x, y, r = plan["circle"]
    return (np.asarray(spots, float) - (x, y)) * (SIZE / 2 / (r * plan["over"]["spare"])) + SIZE / 2


def outlined(eyes, plan):
    """The outline of every part named in `marks`: found under its points, or drawn along its edge."""
    found = {}
    for name, mark in plan["over"]["marks"].items():
        whole = np.zeros((SIZE, SIZE), bool)
        for spot in mark.get("at", []):
            masks, trust = eyes.ask([onto(plan, spot[:2])], [1])
            whole |= masks[spot[2] if len(spot) > 2 else 1 + int(np.argmax(trust[1:]))] > 0
        if "box" in mark:
            masks, _ = eyes.ask(onto(plan, mark["box"]), [2, 3])
            whole |= masks[0] > 0
        for key, value in (("edge", 1), ("cut", 0)):
            for line in mark.get(key, []):
                drawn = whole.astype(np.uint8)
                cv2.fillPoly(drawn, [(onto(plan, line) * 16).round().astype(np.int32)], value, shift=4)
                whole = drawn > 0
        if mark.get("hull"):
            # What lies on it hides its middle; its own outline is taken to run on round it.
            points = np.argwhere(tidy(whole))[:, ::-1].astype(np.int32)
            whole = cv2.fillConvexPoly(np.zeros((SIZE, SIZE), np.uint8), cv2.convexHull(points), 1) > 0
        found[name] = tidy(whole)
    return found


def tidy(mask, reach=5):
    """One clean area: specks go and pinholes close."""
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach))
    mask = cv2.morphologyEx(cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, disc), cv2.MORPH_OPEN, disc)
    count, label, about, _ = cv2.connectedComponentsWithStats(mask)
    keep = [i for i in range(1, count) if about[i, cv2.CC_STAT_AREA] > max(60, .02 * mask.sum())]
    return np.isin(label, keep)


def grown(mask, by):
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * abs(by) + 1,) * 2)
    return (cv2.dilate if by > 0 else cv2.erode)(mask.astype(np.uint8), disc) > 0
