"""Readies a photograph before it is looked at, and outlines what is traced on it by hand.

Nothing is painted in. A spot that something lies over is covered by the same vessel a little
further round, where it shows, since a round vessel looks the same all the way round.
"""
import cv2
import numpy as np


def mended(photo, circle, mend=()):
    """Covers each outlined spot with the picture turned about the middle of the vessel."""
    x, y, _ = circle
    for one in mend:
        size = photo.shape[1::-1]
        turned = cv2.warpAffine(photo, cv2.getRotationMatrix2D((x, y), one["turn"], 1), size, flags=cv2.INTER_CUBIC)
        spot = cv2.fillPoly(np.zeros(photo.shape[:2], np.float32), [np.int32(one["spot"])], 1)
        soft = cv2.GaussianBlur(spot, (0, 0), 4)[..., None]
        photo = (photo * (1 - soft) + turned * soft).round().astype(np.uint8)
    return photo


def continued(crop, shown, plan, spare=1.04, soft=5):
    """Closes the rim of a vessel that the edge of the photograph cuts off, on the square crop round it.

    `shown` is what the photograph covers. The rest of the vessel is the same vessel a little further round,
    at the turn that fits best where the two meet. Food that is cut off stays cut off."""
    size, (x, y, r) = len(crop), plan["circle"]
    k = size / (2 * r * spare)
    a, b, long, short, turn = plan.get("oval", (x, y, r, r, 0))[:5]
    middle, c, s = np.array(((a - x) * k, (b - y) * k)) + size / 2, np.cos(np.radians(turn)), np.sin(np.radians(turn))
    lie = np.array(((c, -s), (s, c))) * (long * k, short * k)       # from a round plate of size one to this one
    row, column = np.mgrid[:size, :size]
    flat = (np.stack((column, row), -1) - middle) @ np.linalg.inv(lie).T
    inside = np.hypot(flat[..., 0], flat[..., 1]) < 1.03
    known, picture = cv2.erode(shown.astype(np.uint8), np.ones((5, 5)), borderValue=1) > 0, crop.astype(np.float32)
    small = lambda one: cv2.resize(one, (256, 256), interpolation=cv2.INTER_AREA)
    turned = {}
    for angle in range(8, 353, 4):
        c, s = np.cos(np.radians(angle)), np.sin(np.radians(angle))
        way = lie @ np.array(((c, -s), (s, c))) @ np.linalg.inv(lie)
        turned[angle] = np.column_stack((way, middle - way @ middle)).astype(np.float32)
    look = lambda one, angle, how: cv2.warpAffine(one, turned[angle], (size, size), flags=how | cv2.WARP_INVERSE_MAP, borderValue=0)
    calm = cv2.GaussianBlur(picture, (0, 0), 3)
    for _ in range(8):
        left = inside & ~known
        if left.sum() < 30:
            break
        # One gap after the other, the largest first.
        _, names, stats, _ = cv2.connectedComponentsWithStats(cv2.dilate(left.astype(np.uint8), np.ones((3, 3))))
        gap = left & (names == 1 + int(np.argmax(stats[1:, 4])))
        beside = (cv2.dilate(gap.astype(np.uint8), np.ones((31, 31))) > 0) & known & inside
        best = None
        for angle in turned:
            there = look(known.astype(np.uint8), angle, cv2.INTER_NEAREST) > 0
            fills = (gap & there).sum() / gap.sum()
            if fills < .25 or (beside & there).sum() < .3 * max(beside.sum(), 1):
                continue
            other = look(calm, angle, cv2.INTER_LINEAR)
            apart = np.abs(other - calm)[beside & there].mean() + .3 * small(other)[small((gap & there).astype(np.uint8)) > 0].std(0).mean()
            if best is None or apart - 40 * fills < best[0]:
                best = apart - 40 * fills, angle, there
        if best is None:
            break
        _, angle, there = best
        fill, new = look(picture, angle, cv2.INTER_CUBIC), gap & there
        share = cv2.GaussianBlur((cv2.dilate(new.astype(np.uint8), np.ones((2 * soft + 1,) * 2)) > 0).astype(np.float32), (0, 0), soft / 2)
        share = np.where(new, 1, np.where(there, share, 0))[..., None]
        picture, known = picture * (1 - share) + fill * share, known | new
        calm = cv2.GaussianBlur(picture, (0, 0), 3)
    return picture.clip(0, 255).round().astype(np.uint8)


def reach(plan):
    """How far the picture must go to hold all that stands beside the vessel, as a share of its rim."""
    x, y, r = plan["circle"]
    extras = plan["extras"]
    lines = [one["outer"] for one in [*extras.get("handles", []), extras.get("tray")] if one]
    return 1.03 * max(np.hypot(*(np.array(line) - (x, y)).T).max() for line in lines) / r


def floored(photo, plan):
    """Lays the floor of a tray where the vessel stands on it: wood of the same picture, in the tray's colour."""
    tray = plan["extras"].get("tray")
    if not tray:
        return photo
    x, y, r = plan["circle"]
    left, top, wide, high = tray["grain"]
    plank = photo[top:top + high, left:left + wide].astype(float)
    # Turned over at each edge, so it goes on without a step.
    plank = np.hstack((plank, plank[:, ::-1]))
    plank = np.vstack((plank, plank[::-1]))
    rows, columns = photo.shape[0] // len(plank) + 1, photo.shape[1] // plank.shape[1] + 1
    wood = np.tile(plank, (rows, columns, 1))[:photo.shape[0], :photo.shape[1]]
    edge = [np.zeros(photo.shape[:2], np.uint8) for _ in range(2)]
    for spot, side in zip(edge, ("outer", "inner")):
        cv2.fillPoly(spot, [np.int32(tray[side])], 1)
    rim = np.median(photo[(edge[0] > 0) & (edge[1] == 0)], axis=0)
    wood *= rim / np.median(plank, axis=(0, 1)) * .9
    row, column = np.mgrid[:photo.shape[0], :photo.shape[1]]
    under = cv2.erode(edge[1], np.ones((9, 9))) * (1 - np.clip((np.hypot(column - x, row - y) / r - 1.04) / .06, 0, 1))
    under = cv2.GaussianBlur(under, (0, 0), 3)[..., None]
    return (photo * (1 - under) + wood * under).clip(0, 255).astype(np.uint8)


def onto(spots, circle, size, spare=1.04):
    """From the photograph to the square crop round the vessel (see.crop), in pixels."""
    x, y, r = circle
    return (np.asarray(spots, float) - (x, y)) * size / (2 * r * spare) + size / 2


def stick(one, circle, shape):
    """The outline of a thin straight thing, from its two ends and its width in the photograph."""
    (a, b), wide = onto([end[:2] for end in one["ends"]], circle, shape[0]), one["wide"] * shape[0] / circle[2] / 2.08
    side = (b - a)[::-1] * (1, -1) / np.linalg.norm(b - a) * wide / 2
    corners = np.array((a - side, b - side, b + side, a + side)) * 16
    return cv2.fillPoly(np.zeros(shape, np.uint8), [corners.round().astype(np.int32)], 1, shift=4) > 0
