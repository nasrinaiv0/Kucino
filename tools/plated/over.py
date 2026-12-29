"""Food that reaches past the rim of its round vessel, and what else a flat skin cannot show.

A leaf, a rolled pancake or a skewer is closed all round: `slab` gives it the measured top, a rounded
edge and a true underside, which wears the photograph folded back under the edge. The vessel goes on
under what covers it: `ringed` carries its glaze round the plate from where the photograph shows it.

`spreads.py` sets each kind of dish from these parts.
"""
import cv2
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from model import Material, Surface
from marks import grown
import skin
import solid

SIZE = skin.SIZE


class Frame(solid.Frame):
    """The crop with more room round the rim. `middle` moves the origin, for a bowl on a tray."""

    def __init__(self, radius, spare, middle=(0, 0)):
        self.cm = radius * spare / (SIZE / 2)
        self.middle = np.array(middle, float)

    def place(self, spots):
        return super().place(spots) - self.middle

    def spot(self, places):
        return super().spot(np.asarray(places, float) + self.middle)

    def around(self, middle):
        return Frame(self.cm * SIZE / 2, 1, middle)

    def far(self):
        """How far each spot of the crop lies from the origin."""
        y, x = np.mgrid[:SIZE, :SIZE]
        return np.linalg.norm(self.place(np.stack((x, y), -1)), axis=-1)


def far_in(mask, frame):
    """How deep each spot lies inside an area, in centimetres."""
    return cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 5) * frame.cm


def lines(mask, frame, gap, soft=2.2):
    """Every edge of an area, holes too, as evenly spaced places."""
    even = cv2.resize(mask.astype(np.float32), None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR)
    even = (skin.smooth(even, soft * 2) > .5).astype(np.uint8)
    found, _ = cv2.findContours(even, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    result = []
    for line in found:
        line = frame.place((line[:, 0] + .5) / 2 - .5)
        for _ in range(8):
            line = (np.roll(line, 1, 0) + 2 * line + np.roll(line, -1, 0)) / 4
        walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.vstack((line, line[:1])), axis=0), axis=1)))
        if walk[-1] < 6 * gap:
            continue
        at = np.linspace(0, walk[-1], int(walk[-1] / gap), endpoint=False)
        result.append(np.stack([np.interp(at, walk, np.append(line[:, i], line[0, i])) for i in (0, 1)], -1))
    return result


def cut(edges, frame, gap, steps):
    """Triangles that fill an outline, with rows of corners at `steps` inside the edge, where it curves."""
    fine = 4
    drawn = np.zeros((SIZE * fine,) * 2, np.uint8)
    cv2.fillPoly(drawn, [(frame.spot(e) * fine + fine / 2).round().astype(np.int32) for e in edges], 1)
    deep = cv2.distanceTransform(drawn, cv2.DIST_L2, 5) * frame.cm / fine

    def inside(places):
        return solid.read(deep, frame.spot(places) * fine + fine / 2)
    flat, ring, total = list(edges), [], 0
    for edge in edges:
        ring += [(total + i, total + (i + 1) % len(edge)) for i in range(len(edge))]
        total += len(edge)
    for edge in edges:
        along = np.roll(edge, -1, 0) - np.roll(edge, 1, 0)
        for _ in range(3):
            along = np.roll(along, 1, 0) + 2 * along + np.roll(along, -1, 0)
        across = np.stack((-along[:, 1], along[:, 0]), -1) / np.maximum(np.linalg.norm(along, axis=1), 1e-9)[:, None]
        if np.mean(inside(edge + across * steps[0] * 2) > 0) < .5:
            across = -across
        for step in steps:
            row = edge + across * step
            flat.append(row[inside(row) > step * .86])
    low, high = np.min([e.min(0) for e in edges], 0), np.max([e.max(0) for e in edges], 0)
    rows = np.arange(low[1], high[1], gap * .87)
    spread = [np.column_stack((row := np.arange(low[0] + (i % 2) * gap / 2, high[0], gap), np.full(len(row), y)))
              for i, y in enumerate(rows)]
    fill = np.vstack(spread)
    flat.append(fill[inside(fill) > steps[-1] + gap * .6])
    spots, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in np.vstack(flat)], ring, [], 0, 1e-7)
    flat = np.array(spots)[:, :2]
    faces = np.array([f for f in faces if len(f) == 3])
    faces = faces[inside(flat[faces].mean(1)) > 0]
    a, b, c = flat[faces].transpose(1, 0, 2)
    flip = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0] < 0
    faces[flip] = faces[flip][:, ::-1]
    return flat, faces, np.maximum(inside(flat), 0), total


def curved(share):
    """The height of a round edge at a share of its reach: 0 at the edge, 1 where it is flat."""
    share = np.clip(share, 0, 1)
    return np.sqrt(1 - (1 - share) ** 2)


def folded(deep, reach, steep, rim_in):
    """Where a round edge reads its picture. A photograph from above squeezes a steep side into a few
    dots, so the side borrows from what lies further in and nothing is drawn out into streaks."""
    share = np.clip(deep / reach, 0, 1)
    walk = rim_in + (reach - rim_in) * np.arccos(1 - share) * 2 / np.pi
    plain = rim_in + (reach - rim_in) * share
    return np.where(share < 1, plain + (walk - plain) * steep, deep)


def leaning(field, spots, reach=5):
    """The way in from an edge at each spot of the crop, as a unit direction."""
    even = skin.smooth(field, reach)
    x, y = cv2.Sobel(even, cv2.CV_64F, 1, 0, ksize=3), cv2.Sobel(even, cv2.CV_64F, 0, 1, ksize=3)
    way = np.stack((solid.read(x, spots), solid.read(y, spots)), -1)
    return way / np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]


def slab(mask, top, bottom, frame, gap=.16, reach=.1, steps=None, rim_in=.05, steep=.9, read=None, sheet=False):
    """A closed solid between two fields of heights. Its edge is round over `reach`, a length or a field.

    Returns the upper and the lower side, so each can have its own look. They share the normals
    of the edge, unless it is a thin `sheet`: there each side keeps its own, or its rim would turn dark."""
    edges = lines(mask, frame, gap)
    widest = float(np.max(reach))
    steps = steps or [widest * (1 - np.cos(np.deg2rad(a))) for a in ((20, 42, 64) if widest < .3 else (15, 28, 41, 54, 68, 80))]
    flat, faces, deep, rim = cut(edges, frame, gap, steps)
    spots = frame.spot(flat)
    reach = np.full(len(flat), widest) if np.isscalar(reach) else solid.read(reach, spots)
    high, low = solid.read(top, spots), solid.read(bottom, spots)
    middle, half = (high + low) / 2, np.maximum(high - low, .02) / 2
    half = half * curved(deep / reach)
    half[:rim] = 0
    if read is None:
        far = folded(deep, reach, steep, rim_in) - deep
        read = spots + leaning(far_in(mask, frame), spots) * (far / frame.cm)[:, None]
    else:
        read = read(flat, spots)
    # The corners of the edge belong to both sides.
    under = np.arange(len(flat))
    under[rim:] += len(flat) - rim
    points = np.vstack((np.column_stack((flat, middle + half)), np.column_stack((flat, middle - half))[rim:]))
    read = np.vstack((read, read[rim:]))
    sides = faces, under[faces][:, ::-1]
    if sheet:
        return [part(points, faced(points, some), read, some) for some in sides]
    facing = faced(points, np.vstack(sides))
    return [part(points, facing, read, some) for some in sides]


def faced(points, faces):
    facing = solid.normals(points, faces)
    facing[np.linalg.norm(facing, axis=1) < .5] = (0, 0, 1)
    return facing


def part(points, facing, spots, faces):
    used, faces = np.unique(faces, return_inverse=True)
    return Surface(points[used], facing[used], np.full((len(used), 3), 255.), spots[used] / SIZE, faces.reshape(-1, 3))


def moved(surface, by):
    surface.pos = surface.pos + np.append(by, 0) if len(by) == 2 else surface.pos + by
    return surface


def thrown(inside, radius, wall, foot, stand=.25, bead=.12):
    """The outside of a round vessel, a wall's thickness below its inside, and its rim. Middle outward."""
    inside = np.array(inside, float) * (radius, 1)
    lip, high = inside[-1]
    half = (radius - lip) / 2
    turn = np.linspace(0, np.pi, 7)[1:-1]
    crown = np.column_stack((lip + half - half * np.cos(turn), high + np.sin(turn) * min(half, bead)))
    path = inside[::-1]
    path = path[path[:, 0] > radius * foot]
    below = np.column_stack((np.minimum(path[:, 0] + (radius - lip), radius - .02 * np.arange(1, len(path) + 1)),
                             np.maximum(path[:, 1] - wall, stand)))
    ring = radius * foot
    base = np.array(((ring, stand), (ring - .05, .05), (ring - .18, 0), (ring - .5, 0), (ring - .6, .1), (0, .12)))
    return np.vstack((inside, crown)), np.vstack(((radius, high - .02), below, base))


def ringed(picture, covered, frame, radius, shifts=(180, 150, 210, 120, 240, 90, 270, 60, 300), wide=3., edge=.975):
    """A turned vessel goes on under what lies on it. At each distance from the middle its colour runs on
    from what can be seen, and its grain or pattern is taken from `shifts` degrees further round the ring."""
    turns, reach = 4096, SIZE // 2
    # The ring reads a little past the rim, so that the rim itself never falls off its picture.
    middle, far = tuple(frame.spot((0, 0))), radius / frame.cm * 1.05
    look = cv2.INTER_CUBIC | cv2.WARP_POLAR_LINEAR
    polar = cv2.warpPolar(picture.astype(np.float32), (reach, turns), middle, far, look).astype(float)
    hidden = cv2.warpPolar(covered.astype(np.uint8), (reach, turns), middle, far, cv2.INTER_NEAREST | cv2.WARP_POLAR_LINEAR) > 0
    pad = turns // 4

    def even(field, across, down):
        field = np.concatenate((field[-pad:], field, field[:pad]))
        return cv2.GaussianBlur(field, (0, 0), across, sigmaY=down)[pad:-pad]
    # Past the rim the photograph shows the table, so the last of the rim is carried on, without its specks.
    last = int(reach * edge / 1.05)
    polar[:, last:] = even(polar[:, last - 5:last].mean(1, keepdims=True).repeat(3, 1), .1, 9)[:, 1:2]
    hidden[:, last:] = hidden[:, last - 1:last]
    share = (~hidden).astype(float)
    total, weight = np.zeros_like(polar), np.zeros(hidden.shape)
    for down, across, trust in ((turns * wide / 360, 1.5, 1), (turns * .06, 3, 1e-2), (turns * .1, 30, 1e-5)):
        w = even(share, across, down) * trust
        total += even(polar * share[..., None], across, down) * trust
        weight += w
    base = total / np.maximum(weight, 1e-12)[..., None]
    fine = polar - base
    open_, grain = ~hidden, np.where(hidden[..., None], 0, fine)
    for shift in shifts:
        by = round(turns * shift / 360)
        there = np.roll(open_ & ~hidden, -by, 0)
        need = ~open_ & there
        grain[need] = np.roll(fine, -by, 0)[need]
        open_ = open_ | need
    soft = cv2.GaussianBlur(grown(hidden, 2).astype(float), (0, 0), 2)[..., None].clip(0, 1)
    whole = polar * (1 - soft) + (base + grain) * soft
    back = cv2.warpPolar(whole.astype(np.float32), (SIZE, SIZE), middle, far, look | cv2.WARP_INVERSE_MAP)
    away = frame.far()
    old = (skin.smooth((covered | (away > radius * (edge - .005))).astype(float), 1.5)[..., None] * 1.6).clip(0, 1)
    return np.where(away[..., None] < radius * 1.02, picture * (1 - old) + back * old, back).clip(0, 255)


def under(picture, mask, ground, margin=9):
    """A surface goes on under what lies on it."""
    return skin.fill(picture.astype(float), mask, ground, margin).astype(float)


def copied(picture, hidden, ground, way, steps, reach=6):
    """Gives a filled place its grain back, taken from the open part of the same surface `steps` dots along
    `way`: down a leaf its veins run alike."""
    base = np.stack([skin.smooth(picture[..., i], reach) for i in range(3)], -1)
    fine, whole = picture - base, picture.copy()
    need, there = hidden & ground, ground & ~grown(hidden, reach * 2)
    for step in steps:
        by = np.float32(((1, 0, way[0] * step), (0, 1, way[1] * step)))
        some = need & (cv2.warpAffine(there.astype(np.uint8), by, (SIZE, SIZE)) > 0)
        whole[some] = (base + cv2.warpAffine(fine, by, (SIZE, SIZE)))[some]
        need &= ~some
    return whole.clip(0, 255)


def patched(picture, known, soft=5):
    """Carries on the pattern of a small area all over, from the largest square of it, turned over at each edge."""
    square = cv2.distanceTransform(np.pad(known, 1)[1:-1, 1:-1].astype(np.uint8), cv2.DIST_C, 3)
    row, column = np.unravel_index(np.argmax(square), square.shape)
    half = int(square.max()) - 3
    patch = picture[row - half:row + half, column - half:column + half].astype(float)
    # Its broad light and shade stay behind, or they would come back in every square.
    wide = np.stack([cv2.GaussianBlur(patch[..., i], (0, 0), half / 3) for i in range(3)], -1)
    patch = (patch - wide * .8 + np.median(patch, axis=(0, 1)) * .8).clip(0, 255)
    pair = np.vstack((np.hstack((patch, patch[:, ::-1])), np.hstack((patch[::-1], patch[::-1, ::-1]))))
    count = SIZE // len(pair) + 1
    share = skin.smooth(grown(known, -soft).astype(float), soft / 2)[..., None]
    return picture * share + np.tile(pair, (count, count, 1))[:SIZE, :SIZE] * (1 - share)


def brushed(tone, size=256):
    """A square of spun metal in the given colour, red first: fine lines round the vessel, a little uneven."""
    lines_ = np.random.default_rng(7).normal(size=(size, size))
    lines_ = cv2.GaussianBlur(np.tile(lines_, (3, 3)), (0, 0), 26, sigmaY=.8)[size:2 * size, size:2 * size]
    broad = cv2.GaussianBlur(np.tile(np.random.default_rng(3).normal(size=(size, size)), (3, 3)), (0, 0), 30)[size:2 * size, size:2 * size]
    light = 1 + .05 * lines_ / lines_.std() + .07 * broad / broad.std()
    return (np.array(tone[::-1], float) * light[..., None]).clip(0, 255)


def raised(high, mask, reach, frame):
    """What the photograph measures finer than `reach` centimetres, as a share: about -1 to 1."""
    share = mask.astype(float) + 1e-4
    wide = reach / frame.cm
    tall = high - skin.smooth(high * share, wide) / skin.smooth(share, wide)
    return tall / max(np.percentile(np.abs(tall[mask]), 97), 1e-6)


def pictures(colour, relief, rough, fine=.8):
    """The three maps of a layer: its colour, its grain and its shine. `colour` is a photograph, blue first."""
    gleam = cv2.resize(skin.shine(rough), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)
    return skin.crisp(colour)[..., ::-1], skin.grain(relief, colour, relief=.7, fine=fine), gleam


class Setting:
    """Gathers the parts of one dish, as (node, material's name, surface, material)."""

    def __init__(self):
        self.parts = []

    def add(self, node, look, surface, maps, bump=1., ao=.8, rough=1.):
        self.parts.append((node, look, surface, Material(rough, maps, bump, 1., ao)))

    def vessel(self, inside, outside, frame, maps, glaze, turns=128, rough=.3, node="vessel", look="Glazed", by=(0, 0)):
        """A turned vessel: inside it wears `maps`, outside a plain glaze."""
        section = solid.rounded(np.vstack((outside[:1], inside[::-1])))
        self.add(node, f"{look} inside", moved(solid.lathe(section, turns, lambda at: frame.spot(at[..., :2])), by), maps, .5, .7)
        self.add(node, f"{look} outside", moved(solid.lathe(solid.rounded(outside[::-1]), turns, solid.wrapped), by),
                 (glaze[..., ::-1], None, None), ao=.7, rough=rough)
