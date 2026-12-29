"""Pieces that lie on a board, a tray or rice: each is a closed solid of its own, with a true thickness.

A piece is known by its outline in the photograph, a field for its top and a field for its
underside. It wears the photograph on top. Where a side turns away from the camera the picture is
folded back over the edge instead of stretched, so no side shows streaks.
"""
import bpy  # noqa: F401  (it brings mathutils)
import cv2
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

import solid
from model import unit

SIZE = solid.SIZE
TAU = 2 * np.pi


def soft(field, reach):
    if reach < 8:
        return cv2.GaussianBlur(field, (0, 0), reach) if reach > 0 else field
    # A wide blur has nothing fine in it, so it is made small, which is many times faster.
    k = 2 ** int(np.log2(reach / 4))
    small = cv2.resize(field, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.GaussianBlur(small, (0, 0), reach / k), field.shape[::-1], interpolation=cv2.INTER_CUBIC)


def masked(field, mask, wide):
    """A blur that takes no notice of what lies outside the mask."""
    share = soft(mask.astype(float), wide)
    return soft(np.where(mask, field, 0.), wide) / np.maximum(share, 1e-3)


def evened(line, gap):
    """A closed line walked in even steps of about `gap`."""
    long = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.vstack((line, line[:1])), axis=0), axis=1)))
    count = max(8, int(round(long[-1] / gap)))
    at = np.linspace(0, long[-1], count, endpoint=False)
    return np.stack([np.interp(at, long, np.append(line[:, i], line[0, i])) for i in (0, 1)], -1)


def turns_left(line):
    x, y = line.T
    return (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() > 0


def outlines(mask, frame, gap, calm=1.6, least=60):
    """The edge of a mask and of the holes in it. The piece always lies to the left of the walk."""
    big = cv2.resize(soft(mask.astype(np.float32), calm), None, fx=4, fy=4, interpolation=cv2.INTER_LINEAR) > .5
    lines, tree = cv2.findContours(big.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    rings = []
    for line, (_, _, _, parent) in zip(lines, tree[0]):
        if cv2.contourArea(line) < least * 16:
            continue
        line = (line[:, 0].astype(float) + .5) / 4 - .5
        for _ in range(12):
            line = (np.roll(line, 1, 0) + 2 * line + np.roll(line, -1, 0)) / 4
        line = evened(frame.place(line), gap)
        rings.append(line if turns_left(line) == (parent < 0) else line[::-1])
    return rings


def outward(ring, calm=2):
    """Which way is out, at each place of a closed line that runs anticlockwise."""
    way = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    out = unit(np.stack((way[:, 1], -way[:, 0]), -1))
    for _ in range(calm):
        out = unit(np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0))
    return out


def filled(rings, frame):
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    shift = 4
    cv2.fillPoly(drawn, [(frame.spot(ring) * 2 ** shift).round().astype(np.int32) for ring in rings], 1, shift=shift)
    return drawn


def away_from(rings, frame):
    """How far every spot within the rings is from the nearest of them, in centimetres."""
    return cv2.distanceTransform(filled(rings, frame), cv2.DIST_L2, 5) * frame.cm


def web(rings, gap, away, frame):
    """Triangles over the area within the rings. The rings' own points come first."""
    points = np.vstack(rings)
    edge = len(points)
    if gap:
        low, high = points.min(0), points.max(0)
        rows = [np.column_stack((x := np.arange(low[0] + (i % 2) * gap / 2, high[0], gap), np.full(len(x), y)))
                for i, y in enumerate(np.arange(low[1], high[1], gap * .87))]
        fill = np.vstack(rows)
        fill = fill[solid.read(away, frame.spot(fill)) > gap * .62]
        points = np.vstack((points, fill))
    links, start = [], 0
    for ring in rings:
        links += [(start + i, start + (i + 1) % len(ring)) for i in range(len(ring))]
        start += len(ring)
    spots, _, faces, origin, *_ = delaunay_2d_cdt([Vector(p) for p in points], links, [], 0, 1e-7)
    # Blender may merge or reorder. Everything is led back to the points that went in.
    back = np.array([one[0] if one else -1 for one in origin])
    faces = back[np.array([f for f in faces if len(f) == 3])]
    faces = faces[(faces >= 0).all(1)]
    a, b, c = points[faces].transpose(1, 0, 2)
    size = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]
    faces[size < 0] = faces[size < 0][:, ::-1]
    within = solid.read(filled(rings, frame).astype(float), frame.spot((a + b + c) / 3)) > .5
    return points, faces[within & (np.abs(size) > 1e-9)], edge


def shed(top, away, start, rim, reach, least=.55):
    """How far from its edge each part of a piece takes its picture from.

    The picture is spread evenly over the way down to the edge, so a steep part shows it as large as a
    level one. The band that gives its picture to the slope is made wider until none of it is drawn out
    more than `least` allows. Gives the steps inward, where each takes its picture from, and the band."""
    end = max(np.nanmax(away), start + .02)
    steps = np.linspace(start, end, 60)
    ring = np.digitize(away, steps)
    high = np.array([top[ring == i].mean() if (ring == i).any() else np.nan for i in range(1, 61)])
    good = np.isfinite(high)
    high = np.interp(np.arange(60), np.arange(60)[good], high[good])
    walk = np.append(0, np.cumsum(np.hypot(np.diff(steps), np.diff(high))))
    wide = (steps - rim) / np.maximum(walk, 1e-6)
    fits = np.nonzero((steps >= min(reach, end)) & (wide >= least))[0]
    last = fits[0] if len(fits) else 59
    taken = np.where(np.arange(60) <= last, rim + walk / walk[last] * (steps[last] - rim), steps)
    return steps, taken, steps[last]


def shell(rings, top, under, frame, gap=.12, fillet=.0, belly=0., rows=2, rim=.06, sheet=True, least=.55,
          most=.8, pace=.8, again=False):
    """A closed solid within `rings`, between the fields `top` and `under`.

    `fillet` rounds its edge, `belly` lets its side swell, `rim` leaves out the last hair of the
    piece in the photograph, which is its shadow. Returns points, faces and places on the crop."""
    drawn = filled(rings, frame)
    away = cv2.distanceTransform(drawn, cv2.DIST_L2, 5) * frame.cm
    outs = [outward(ring) for ring in rings]
    out = np.vstack(outs)
    inner = [ring - o * fillet for ring, o in zip(rings, outs)]
    flat, faces, edge = web(inner, gap, away - fillet, frame)
    # The way from the edge inward, for moving the picture.
    even = soft(np.minimum(away, max(most, 1.6)).astype(np.float64), 4)
    gx, gy = cv2.Sobel(even, cv2.CV_64F, 1, 0, ksize=5), cv2.Sobel(even, cv2.CV_64F, 0, 1, ksize=5)
    steps, depth, far = shed(top, np.where(drawn > 0, away, np.nan), fillet, rim, most, least)

    def pictured(places, distance, taken, inward=None):
        spots = frame.spot(places)
        if inward is None:
            # On the ridge between two sides there is no way inward, and the picture stays where it is.
            inward = np.stack((solid.read(gx, spots), -solid.read(gy, spots)), -1) / (128 * frame.cm)
            sure = np.linalg.norm(inward, axis=1, keepdims=True)
            inward *= np.clip((sure - .25) / .6, 0, 1) / np.maximum(sure, 1e-6)
        return frame.spot(places + inward * (taken - distance)[:, None])

    here = solid.read(away, frame.spot(flat))
    here[:edge] = fillet
    points = [np.column_stack((flat, solid.read(top, frame.spot(flat))))]
    places = [pictured(flat, here, np.interp(here, steps, depth))]
    places[0][:edge] = pictured(flat[:edge], here[:edge], np.interp(here[:edge], steps, depth), -out)
    tris, total = [faces], len(flat)
    ring = np.vstack(rings)
    high = points[0][:edge, 2]
    low = solid.read(under, frame.spot(ring))
    low = np.minimum(low, high - max(2.02 * fillet, .01))
    turn = np.linspace(0, np.pi / 2, 4 if fillet else 1)[1:]
    path = [(fillet * (1 - np.sin(a)), high - fillet * (1 - np.cos(a))) for a in turn]
    for share in np.linspace(0, 1, rows + 1)[1:-1] if fillet else np.linspace(0, 1, rows + 2)[1:-1]:
        path.append((-belly * np.sin(np.pi * share), high - fillet + (low - high + 2 * fillet) * share))
    if fillet:
        path += [(fillet * (1 - np.cos(a)), low + fillet * (1 - np.sin(a))) for a in np.linspace(0, np.pi / 2, 4)]
    before = np.arange(edge)
    after = np.concatenate([np.roll(np.arange(len(r)), -1) + n
                            for r, n in zip(rings, np.cumsum([0] + [len(r) for r in rings[:-1]]))])
    # Below its edge the side wears the same picture again, mirrored, down to where it stands.
    way = [np.column_stack((ring - out * inset, np.broadcast_to(level, edge))) for inset, level in path]
    long = sum(np.linalg.norm(b - a, axis=1) for a, b in zip([points[0][:edge], *way], way))
    # `again` lets it come more than once, for a long plain side.
    if not again:
        pace = np.minimum(pace, .95 * (far - rim) / np.maximum(long, 1e-6))
    walked, last = np.full(edge, rim), points[0][:edge]

    def sew(first, second):
        a, b, c, d = first, first[after], second[after], second
        tris.extend((np.stack((a, d, c), -1), np.stack((a, c, b), -1)))

    for inset, level in path:
        place = np.column_stack((ring - out * inset, np.broadcast_to(level, edge)))
        walked = walked + pace * np.linalg.norm(place - last, axis=1)
        points.append(place)
        places.append(pictured(place[:, :2], np.full(edge, inset), far - np.abs(far - rim - (walked - rim) % (2 * (far - rim))), -out))
        now = np.arange(total, total + edge)
        sew(before, now)
        before, last, total = now, place, total + edge
    if sheet:
        # The underside of something thin follows it, and shows when it lifts.
        beneath = np.column_stack((flat, np.minimum(solid.read(under, frame.spot(flat)), points[0][:, 2] - .008)))
        beneath[:edge, 2] = np.minimum(low, beneath[:edge, 2])
        points.append(beneath)
        places.append(places[0])
        tris.append(faces[:, ::-1] + total)
        sew(before, np.arange(total, total + edge))
    else:
        spots, faces, _ = web([(ring - out * path[-1][0])[s:e] for s, e in parted(rings)], 0, away, frame)
        tris.append(before[faces[:, ::-1]])
    return np.vstack(points), np.vstack(tris), np.vstack(places)


def parted(rings):
    ends = np.cumsum([0] + [len(ring) for ring in rings])
    return list(zip(ends[:-1], ends[1:]))


def box(wide, deep, corner, gap=.3, turns=8):
    """A rectangle with round corners about the middle, anticlockwise."""
    corner = max(corner, 1e-3)
    a = np.linspace(0, np.pi / 2, turns + 1)
    line = np.vstack([np.column_stack((x * (wide / 2 - corner) + corner * np.cos(a + n * np.pi / 2),
                                       y * (deep / 2 - corner) + corner * np.sin(a + n * np.pi / 2)))
                      for n, (x, y) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))])
    result = []
    for p, q in zip(line, np.roll(line, -1, 0)):
        count = max(1, int(np.ceil(np.linalg.norm(q - p) / gap)))
        result.append(p + (q - p) * np.linspace(0, 1, count, endpoint=False)[:, None])
    return np.vstack(result)


def axes(mask, frame):
    """The middle of a piece, its long way and its half length and half width."""
    y, x = np.nonzero(mask)
    spots = frame.place(np.column_stack((x, y)))
    middle = (spots.max(0) + spots.min(0)) / 2
    way = np.linalg.eigh(np.cov((spots - middle).T))[1][:, 1]
    way = way if way[1] > 0 else -way
    along, across = (spots - middle) @ way, (spots - middle) @ np.array((way[1], -way[0]))
    ends = [np.percentile(v, (.5, 99.5)) for v in (along, across)]
    middle = middle + way * ends[0].mean() + np.array((way[1], -way[0])) * ends[1].mean()
    return middle, way, np.ptp(ends[0]) / 2, np.ptp(ends[1]) / 2


def along(frame, middle, way):
    """Every spot of the crop, measured along and across a piece, in centimetres."""
    y, x = np.mgrid[:SIZE, :SIZE]
    spots = frame.place(np.stack((x, y), -1)) - middle
    return spots @ way, spots @ np.array((way[1], -way[0]))


def grain(sides=5, bend=.05):
    """One grain of rice, a unit long: plump, a little bent, blunt at its ends."""
    t = np.array((-.62, .62))
    a = np.arange(sides) / sides * TAU
    fat = (1 - np.abs(t) ** 2.6) ** .5
    body = np.stack((np.repeat(t[:, None], sides, 1) / 2, np.outer(fat, np.cos(a)) / 2,
                     np.outer(fat, np.sin(a)) / 2 - bend * (t[:, None] ** 2)), -1).reshape(-1, 3)
    points = np.vstack((body, (-.5, 0, -bend), (.5, 0, -bend)))
    index = np.arange(len(body)).reshape(-1, sides)
    p, q = index[:-1], np.roll(index, -1, 1)[:-1]
    r, s = np.roll(index, -1, 1)[1:], index[1:]
    ends = len(body)
    faces = np.vstack((np.stack((p, r, q), -1).reshape(-1, 3), np.stack((p, s, r), -1).reshape(-1, 3),
                       np.column_stack((np.full(sides, ends), index[0], np.roll(index[0], -1))),
                       np.column_stack((np.full(sides, ends + 1), np.roll(index[-1], -1), index[-1]))))
    a, b, c = points[faces].transpose(1, 0, 2)
    inside = (np.cross(b - a, c - a) * (a + b + c)).sum(1) < 0
    faces[inside] = faces[inside][:, ::-1]
    return points, faces


def grains(spots, facing, rng, long=.56, girth=.27, spots_on=None, tone=(238, 230, 214), stray=.45):
    """Rice pressed onto a surface: one grain at each spot, lying along it, each a little its own way."""
    shape, faces = grain()
    count = len(spots)
    lie = unit(np.cross(facing, rng.normal(size=(count, 3))))
    up = unit(facing + stray * rng.normal(size=(count, 3)))
    lie = unit(lie - up * (lie * up).sum(1, keepdims=True))
    side = np.cross(up, lie)
    size = rng.uniform(.88, 1.1, (count, 3)) * (long, girth, girth * .86)
    body = shape[None] * size[:, None]
    turned = body[..., :1] * lie[:, None] + body[..., 1:2] * side[:, None] + body[..., 2:] * up[:, None]
    points = (turned + spots[:, None]).reshape(-1, 3)
    faces = (faces[None] + np.arange(count)[:, None, None] * len(shape)).reshape(-1, 3)
    shade = np.repeat(rng.uniform(.93, 1.03, (count, 1)) * np.array(tone), len(shape), 0)
    places = np.zeros((len(points), 2)) if spots_on is None else spots_on(points)
    return solid.surface(points, faces, places, shade.clip(0, 255))


def pillow(half, high, count, rng, tight=.0):
    """Even spots on the side and top of a pressed block of rice, and which way they face."""
    share = (np.arange(count * 3) + rng.uniform(0, .5, count * 3)) / (count * 3)
    turn = np.arange(count * 3) * 2.39996323
    z = share * 1.0
    flat = np.column_stack((np.cos(turn), np.sin(turn)))
    # A rounded block: nearly square in plan, softer toward the top.
    square = (np.abs(flat) ** 3.2).sum(1) ** (-1 / 3.2)
    swell = (1 - np.clip(z, 0, .999) ** 3.4) ** (1 / 2.6)
    swell *= .93 + .07 * np.sin(np.pi * np.minimum(z * 1.3, 1))
    spots = np.column_stack((flat * square[:, None] * swell[:, None] * half, z * high))
    facing = np.column_stack((flat / np.array(half) * min(half), (z ** 2.2)))
    return spots[:count * 3:3], unit(facing[::3])
