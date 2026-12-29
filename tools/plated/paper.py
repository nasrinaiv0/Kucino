"""Paper, foil, a napkin or a flat bread's wrap under the food: thin, stiff and creased.

Paper does not bend like dough. It is made of flat facets that meet in sharp folds, it spans the hollow of
a plate instead of filling it, its free corners rise, and only what lies on it presses it down."""
import cv2
import numpy as np

import solid
from bodies import SIZE, deep

THICK = .022
# How a sheet folds: size of its facets in cm, height of its folds, how far free edges rise, and how sharp a fold is.
SORTS = {
    "paper": dict(facet=3.4, fold=.2, rise=.7, sharp=1.), "foil": dict(facet=1.5, fold=.14, rise=.7, sharp=1.),
    "cloth": dict(facet=5., fold=.3, rise=.1, sharp=.25), "leaf": dict(facet=6., fold=.2, rise=.4, sharp=.35),
}


def facets(shape, facet, pick):
    """A crumpled sheet: every place takes the height of one of many tilted planes, so folds are straight and sharp."""
    y, x = np.mgrid[:shape[0], :shape[1]].astype(np.float32)
    total = np.zeros(shape, np.float32)
    for size, high in ((facet, 1.), (facet * .45, .3)):
        count = max(6, int(shape[0] * shape[1] / size ** 2))
        spots = pick.uniform((0, 0), shape, (count, 2)).astype(np.float32)
        height = pick.normal(0, 1, count)
        tilt = pick.normal(0, .8, (count, 2)) / size
        near, best = np.full(shape, np.inf, np.float32), np.zeros(shape, np.float32)
        second, other = np.full(shape, np.inf, np.float32), np.zeros(shape, np.float32)
        for (v, u), h, (a, b) in zip(spots, height, tilt):
            away = np.hypot(x - u, y - v)
            plane = h + (x - u) * a + (y - v) * b
            closer = away < near
            second, other = np.where(closer, near, np.where(away < second, away, second)), np.where(closer, best, np.where(away < second, plane, other))
            near, best = np.where(closer, away, near), np.where(closer, plane, best)
        # Along a fold both facets have the same height, so the sheet never tears.
        share = np.clip((second - near) / (size * .8), 0, 1)
        total += high * (best * (.5 + .5 * share) + other * (.5 - .5 * share))
    return total / max(total.std(), 1e-6)


def straight(mask, loose):
    """The sheet as it was cut: the straight edges round it, whatever lies on it or bites into its outline."""
    lines, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    line = cv2.approxPolyDP(cv2.convexHull(np.concatenate(lines)), loose, True)
    return cv2.fillPoly(np.zeros(mask.shape, np.uint8), [line], 1) > 0


def made(body, wall, pressed, photo, frame, seed):
    """The sheet's two sides and its edge. `wall` is the height of the vessel, `pressed` where food lies on the sheet."""
    one = SORTS[body.one.get("sort", "paper")] | body.one
    if one.get("cut"):
        body.whole = straight(body.whole, one["cut"] / frame.cm)
    whole = body.whole
    pick = np.random.default_rng(seed)
    low = 4                                            # It is worked out on every fourth pixel and read between them.
    small = lambda f: cv2.resize(f.astype(np.float32), None, fx=1 / low, fy=1 / low, interpolation=cv2.INTER_AREA)
    cm = frame.cm * low
    fold = facets((SIZE // low,) * 2, one["facet"] / cm, pick)
    if one["sharp"] < 1:
        fold = cv2.GaussianBlur(fold, (0, 0), one["facet"] / cm * .3 * (1 - one["sharp"]))
    fold = cv2.resize(cv2.GaussianBlur(fold, (0, 0), .6), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC)
    # A stiff sheet spans hollows: it rests on the highest places under it.
    reach = int(3.2 / cm) | 1
    span = cv2.morphologyEx(small(wall), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach)))
    lies = np.maximum(cv2.resize(cv2.GaussianBlur(span, (0, 0), reach * .22), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC), wall)
    free = np.clip(deep(~pressed) * frame.cm / 1.6, 0, 1)
    free = cv2.GaussianBlur((free * free * (3 - 2 * free)).astype(np.float32), (0, 0), 4)
    away = deep(whole) * frame.cm
    # Corners are free on two sides, so they rise most.
    corner = 1 - np.clip(cv2.GaussianBlur(whole.astype(np.float32), (0, 0), 1.1 / frame.cm) * 2 - .05, 0, 1)
    broad = cv2.GaussianBlur(pick.normal(size=(SIZE // 16,) * 2).astype(np.float32), (0, 0), 6)
    broad = cv2.resize(broad / broad.std(), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC)
    rise = one["rise"] * (np.clip(1 - away / 2.6, 0, 1) ** 2 * np.clip(.45 + .4 * broad, 0, 1.4) + corner * 1.5)
    # Folds that the photograph shows as light and dark lines.
    light = photo @ np.array((.114, .587, .299)) / 255.
    seen = np.clip(cv2.GaussianBlur(light, (0, 0), 1.6) - cv2.GaussianBlur(light, (0, 0), 14), -.12, .12) * body.seen
    top = lies + THICK + free * (one["fold"] * (fold + 1.1) + rise) + cv2.GaussianBlur(seen, (0, 0), 1.2) * .5 * free + .01
    top = np.maximum(top, wall + THICK)
    body.base, body.top = top - THICK, np.where(whole, top, -9)
    step = one.get("step", .13)
    points, faces = grid(whole, top, frame, step)
    count = len(points)
    rim = border(faces)
    under = points - (0, 0, THICK)
    body.points = np.vstack((points, under))
    body.faces = np.vstack((faces, faces[:, ::-1] + count, np.column_stack((rim[:, 0], rim[:, 0] + count, rim[:, 1])), np.column_stack((rim[:, 1], rim[:, 0] + count, rim[:, 1] + count))))
    return body


def grid(whole, top, frame, step):
    """Triangles over the outline. Those on the edge are drawn onto it, so the cut is clean."""
    from scipy.spatial import Delaunay
    lines, _ = cv2.findContours(whole.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    line = max(lines, key=len)[:, 0].astype(float)
    line = np.stack([np.convolve(np.pad(line[:, k], 2, "wrap"), np.ones(5) / 5, "valid") for k in (0, 1)], -1)
    pixels = step / frame.cm
    ring = line[::max(1, round(pixels))]
    x, y = np.meshgrid(np.arange(0, SIZE, pixels), np.arange(0, SIZE, pixels * .866))
    x[1::2] += pixels / 2
    spots = np.column_stack((x.ravel(), y.ravel()))
    spots = spots[(spots < SIZE - 1).all(1)]
    spots = spots[deep(whole)[spots[:, 1].astype(int), spots[:, 0].astype(int)] > pixels * .6]
    spots = np.vstack((ring, spots))
    faces = Delaunay(spots).simplices
    middle = spots[faces].mean(1)
    faces = faces[whole[middle[:, 1].astype(int), middle[:, 0].astype(int)]]
    flat = frame.place(spots)
    a, b, c = flat[faces[:, 0]], flat[faces[:, 1]], flat[faces[:, 2]]
    turn = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    faces = np.where((turn < 0)[:, None], faces[:, ::-1], faces)[np.abs(turn) > 1e-9]
    return np.column_stack((flat, solid.read(top, spots))), faces


def border(faces):
    """The edges that only one triangle has, in its own direction."""
    edges = np.concatenate((faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]))
    _, back, count = np.unique(np.sort(edges, 1), axis=0, return_inverse=True, return_counts=True)
    return edges[count[back.ravel()] == 1]
