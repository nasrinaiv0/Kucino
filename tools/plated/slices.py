"""Slices of roast meat that lean on each other, as solids with their own thickness.

A picture from above shows two sides of a leaning slice: the cut face, and behind its upper edge the
crust, which is how thick it is. Where they meet is read off the photograph (marks.json). From that
line the face runs down towards the viewer and the crust runs down away from them, as in a real slab.
"""
import bpy  # noqa: F401  (brings mathutils)
import cv2
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

import skin
import solid

SIZE = solid.SIZE
GAP = .12           # centimetres between corners
ROUND = .1          # the edge between face and crust
LOWEST = .5         # how high the lower edge of a face stays over the plate
BELLY = .07
SEEN = .38          # crust narrower than this in the picture is too little to go by
LEAN = 34           # degrees a slice lies back, where its neighbours let it


def filled(edge, gap):
    """Triangles that fill a closed line. The line comes first among the places."""
    count = len(edge)
    low, high = edge.min(0), edge.max(0)
    rows = np.arange(low[1], high[1], gap * .87)
    inner = np.vstack([np.column_stack((x := np.arange(low[0] + (i % 2) * gap / 2, high[0], gap), np.full(len(x), y)))
                       for i, y in enumerate(rows)])
    near = np.array([cv2.pointPolygonTest(edge.astype(np.float32), tuple(map(float, p)), True) for p in inner])
    ring = [(i, (i + 1) % count) for i in range(count)]
    spots, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in np.vstack((edge, inner[near > gap * .6]))], ring, [], 1, 1e-7)
    flat = np.array(spots)[:, :2]
    faces = np.array([f for f in faces if len(f) == 3])
    a, b, c = flat[faces].transpose(1, 0, 2)
    a, b = b - a, c - a
    flip = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0
    faces[flip] = faces[flip][:, ::-1]
    return flat, faces


def spread(points, count):
    """Evenly spaced places along an open line of any number of columns."""
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(points[:, :2], axis=0), axis=1)))
    at = np.linspace(0, walk[-1], count)
    line = np.stack([np.interp(at, walk, points[:, i]) for i in range(points.shape[1])], -1)
    for _ in range(3):
        line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    return line


class Slab:
    """One slice: its two edges on the table, in centimetres, and how it leans."""

    def __init__(self, mark, frame, place):
        top = np.array(mark["top"], float)
        pairs = np.hstack([frame.place(place(top[:, i:i + 2])) for i in (0, 2)])
        low = frame.place(place(mark["low"]))
        long = np.linalg.norm(np.diff(pairs[:, :2], axis=0), axis=1).sum()
        pairs = spread(pairs, int(long / GAP))
        under = np.vstack((pairs[-1:, :2], low, pairs[:1, :2]))
        under = spread(under, int(np.linalg.norm(np.diff(under, axis=0), axis=1).sum() / GAP))[1:-1]
        self.count, self.above = len(pairs) + len(under), len(pairs)
        self.front = np.vstack((pairs[:, :2], under))[::-1]         # anticlockwise from above
        shift = np.vstack((pairs[:, 2:] - pairs[:, :2], np.zeros_like(under)))[::-1]
        for _ in range(2):
            shift = (np.roll(shift, 1, 0) + 2 * shift + np.roll(shift, -1, 0)) / 4
        self.shift = shift
        self.upper = np.arange(self.count) >= len(under)
        # The way up the face is square to the line from its one end to its other.
        across = pairs[-1, :2] - pairs[0, :2]
        self.up = np.array((-across[1], across[0])) / np.linalg.norm(across)
        self.top = (self.front @ self.up).max()

    def lean(self, height, slope):
        self.height, self.slope = height, np.tan(np.deg2rad(slope))

    def face(self, places):
        return self.height - (self.top - places @ self.up) * self.slope

    def back(self):
        return self.face(self.front) - np.linalg.norm(self.shift, axis=1) / self.slope

    def silhouette(self, frame):
        drawn = np.zeros((SIZE, SIZE), np.uint8)
        for line in (self.front, self.front + self.shift):
            cv2.fillPoly(drawn, [frame.spot(line).round().astype(np.int32)], 1)
        return cv2.morphologyEx(drawn, cv2.MORPH_CLOSE, np.ones((5, 5))) > 0


def rest(slab, before, ground, height, slope, frame):
    """Leans a slice on the one before it: its far edge meets that face, and it stands on the plate."""
    if before is None:
        return slab.lean(ground + height, slope)
    far = slab.front + slab.shift
    seen = slab.upper & (solid.read(before.silhouette(frame), frame.spot(far)) > .5)
    best = None
    for rise in np.arange(-.5, .55, .1):
        for lean in np.arange(24, 46):
            slab.lean(ground + height + rise, lean)
            gap = np.median((slab.back() - before.face(far))[seen]) + .03
            sunk = max(0, ground + LOWEST - slab.face(slab.front).min())
            cost = (gap / .05) ** 2 + (sunk / .05) ** 2 + ((lean - slope) / 6) ** 2 + (rise / .3) ** 2
            if best is None or cost < best[0]:
                best = cost, rise, lean
    return slab.lean(ground + height + best[1], best[2])


def worn(slab, next_):
    """Where on the photograph each place of the crust is seen: a pair, by the face and by the far edge.

    The crust shows only above the slice. Its ends and its underside wear the nearest of it, mirrored.
    A slice that lies too flat to show any wears that of the slice after it."""
    long = np.linalg.norm(slab.shift, axis=1)
    if next_ is not None and np.percentile(long[slab.upper], 60) < SEEN:
        other = worn(next_, None)
        return other[np.linspace(0, len(other) - 1, slab.count).round().astype(int)]
    good = np.flatnonzero(slab.upper & (long > min(SEEN, np.percentile(long[slab.upper], 60))))
    at = np.arange(slab.count)
    way = (good[None] - at[:, None] + slab.count // 2) % slab.count - slab.count // 2
    near = way[at, np.abs(way).argmin(1)]
    # Mirrored in the first place where it is seen, and there from the nearest place that is.
    there = (at + 2 * near) % slab.count
    there = good[np.abs((good[None] - there[:, None] + slab.count // 2) % slab.count - slab.count // 2).argmin(1)]
    there = np.where(near == 0, at, there)
    pairs = np.hstack((slab.front, slab.front + slab.shift))[there]
    return (np.roll(pairs, 1, 0) + 2 * pairs + np.roll(pairs, -1, 0)) / 4


def mesh(slab, crust, floor, frame, hidden, relief):
    """The slice as one closed skin: corners, triangles, and where each corner sits on the photograph."""
    flat, faces = filled(slab.front, GAP)
    n = slab.count
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    cv2.fillPoly(drawn, [frame.spot(slab.front).round().astype(np.int32)], 1)
    near = solid.read(cv2.distanceTransform(drawn, cv2.DIST_L2, 5) * frame.cm, frame.spot(flat)).clip(0, ROUND)
    near[:n] = 0
    drop = ROUND - np.sqrt(np.maximum(0, ROUND ** 2 - (ROUND - near) ** 2))
    share = np.clip(near / ROUND, 0, 1)
    spots = frame.spot(flat)
    points = [np.column_stack((flat, slab.face(flat) - drop + solid.read(relief, spots) * share))]
    places = [hidden(spots)]
    tris = [faces]
    # The crust: from the edge of the face back to the far edge, then down behind to the plate.
    edge = points[0][:n]
    twin = crust
    ground = solid.read(floor, frame.spot(slab.front + slab.shift)) + .01
    far = slab.back()
    far = np.where(slab.upper, far, ground + (edge[:, 2] - ground) * .4)
    far = cv2.GaussianBlur(np.concatenate((far[-6:], far, far[:6])).reshape(-1, 1), (1, 0), 0, sigmaY=1.5).ravel()[6:-6]
    far = np.maximum(far, ground + .15)
    away = np.where((np.linalg.norm(slab.shift, axis=1) > .1)[:, None], slab.shift, 0)
    out = _out(slab.front)
    middle = slab.front.mean(0)
    before, total = np.arange(n), len(flat)

    def ring(place, height, across):
        nonlocal before, total
        points.append(np.column_stack((place, height)))
        spot = frame.spot(twin[:, :2] + (twin[:, 2:] - twin[:, :2]) * across)
        places.append(spot)
        now = np.arange(total, total + n)
        if before is not None:
            after, then = np.roll(before, -1), np.roll(now, -1)
            tris.extend((np.stack((before, now, then), -1), np.stack((before, then, after), -1)))
        before, total = now, total + n

    before = None
    ring(edge[:, :2], edge[:, 2], .03)
    for at in (.12, .27, .43, .6, .77, .9, 1.):
        # Fat and fibre swell, so the crust is rounded and not flat.
        swell = BELLY * np.sin(np.pi * min(at * 1.02, 1)) ** .7
        grown = solid.read(relief, frame.spot(twin[:, :2] + (twin[:, 2:] - twin[:, :2]) * at)) * 1.4
        height = edge[:, 2] + (far - edge[:, 2]) * at + (swell + grown) * slab.upper - (.05 if at == 1. else 0)
        ring(edge[:, :2] + away * at + out * (swell * np.where(slab.upper, .5, 1.5))[:, None], height, .03 + .9 * at)
    last = points[-1]
    for at, back in ((.12, .82), (.5, .5), (1., .1)):
        # The far side goes on down under the slice, out of sight.
        pull = np.where(slab.upper, .22, .1) * at
        ring(last[:, :2] + (middle - last[:, :2]) * pull[:, None] * .6, last[:, 2] + (ground - last[:, 2]) * at, back)
    points.append(np.append(middle, ground.mean())[None])
    places.append(frame.spot(middle)[None])
    tris.append(np.stack((np.roll(before, -1), before, np.full(n, total)), -1))
    return np.vstack(points), np.vstack(tris), np.vstack(places)


def _out(line):
    along = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    out = np.column_stack((along[:, 1], -along[:, 0]))
    for _ in range(4):
        out = (np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0)) / 4
    return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)


def folded(covered, spots, most=26):
    """Under the next slice the face goes on as it was before it: mirrored in the edge that covers it."""
    deep, labels = cv2.distanceTransformWithLabels(covered.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    row, column = np.nonzero(~covered)
    nearest = np.zeros((labels.max() + 1, 2))
    nearest[labels[row, column]] = np.column_stack((column, row))
    at = np.clip(spots.round().astype(int), 0, SIZE - 1)
    inside = covered[at[:, 1], at[:, 0]]
    edge = nearest[labels[at[:, 1], at[:, 0]]]
    way = edge - spots
    long = np.linalg.norm(way, axis=1, keepdims=True)
    return np.where(inside[:, None], edge + way / np.maximum(long, 1e-6) * np.minimum(long + 1, most), spots)


def lay(marks, plan, colour, floor, frame, place):
    """All slices of the dish, one after the other, and what of the plate they cover."""
    columns, slabs = {}, []
    for mark in marks["slices"]:
        slab = Slab(mark, frame, place)
        row = columns.setdefault(mark["column"], [])
        heights = plan["heights"]
        ground = solid.read(floor, frame.spot(slab.front.mean(0)[None]))[0]
        rest(slab, row[-1] if row else None, ground, heights[min(len(row), len(heights) - 1)],
             LEAN if row else plan["flat"], frame)
        row.append(slab)
        slabs.append(slab)
    light = skin.level(colour)
    # Muscles bulge between the seams that part them, and the seams are dark.
    relief = (skin.smooth(light, 3) - skin.smooth(light, 14)).clip(-.12, .12) * .55
    shapes = [slab.silhouette(frame) for slab in slabs]
    found = []
    for i, slab in enumerate(slabs):
        over = np.any([s for s, other in zip(shapes[i + 1:], slabs[i + 1:])] or [np.zeros_like(shapes[0])], axis=0)
        over = cv2.dilate(over.astype(np.uint8), np.ones((5, 5))) > 0
        after = next((s for s, mark in zip(slabs[i + 1:], marks["slices"][i + 1:])
                      if mark["column"] == marks["slices"][i]["column"]), None)
        found.append(mesh(slab, worn(slab, after), floor, frame, lambda spots: folded(over, spots), relief))
        print(f"  slice {i + 1}: {slab.height:.1f} cm high, leans {np.rad2deg(np.arctan(slab.slope)):.0f} degrees", flush=True)
    crust = np.zeros((SIZE, SIZE), np.uint8)
    for slab in slabs:
        cv2.fillPoly(crust, [frame.spot(slab.front + slab.shift).round().astype(np.int32)], 1)
        cv2.fillPoly(crust, [frame.spot(slab.front).round().astype(np.int32)], 0)
    return found, np.any(shapes, axis=0), crust > 0
