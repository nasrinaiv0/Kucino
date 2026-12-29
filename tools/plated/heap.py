"""A heap: large pieces of food, each a closed solid of its own, resting on those below it.

The outline of every piece is traced on the photograph, and guessed where another piece hides it.
The photograph gives its colours, and how its top is shaped. Its thickness follows from its width, and it is
let down until it rests on what lies there. Its sides wear its own skin, continued (grow.py), so
nothing is stretched down them. Centimetres, +Z up, like solid.py.
"""
from typing import NamedTuple

import cv2
import numpy as np
from scipy.optimize import linprog
from scipy.signal import fftconvolve
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree

import crumbs
import skin
import solid
from grow import grow, lit
from model import Material, unit

SIZE = skin.SIZE
FINER = 1.125   # the pieces keep the photograph this much larger than the rest
RING = 1.        # how far the skin goes on past the outline, in centimetres
LEAN = .55      # where a side is steeper than this, the photograph no longer shows it
SHEET, GAP = 1024, 4
BARE = (150, 90, 40)
DEEPER = (.88, .85, .93)   # the glaze without its lamps, which had made the photograph lighter
PIECE = {"plump": .92, "under": .62, "rough": .3}


def pooled(ground, picture, hidden, within):
    """The plate under a heap. Sauce ran down there, as it did all round it: (its colours, where the sauce is)."""
    round_ = (cv2.dilate(hidden.astype(np.uint8), np.ones((61, 61))) > 0) & within & ~hidden
    light = skin.level(picture)
    sauce = round_ & (picture[..., 2] > 2.5 * picture[..., 1]) & (light < np.median(light[round_]))
    if sauce.sum() < 200:
        return ground, np.zeros(hidden.shape)
    deep = cv2.erode(hidden.astype(np.uint8), np.ones((41, 41))).astype(float)
    # It has an uneven edge, like the pools that can be seen.
    chance = skin.smooth(np.random.default_rng(4).normal(size=hidden.shape), 12) * 12 * 3.5
    deep = np.clip(skin.smooth(deep, 7) * 1.5 - .3 + .25 * chance, 0, 1) * skin.smooth(deep, 3)
    share = .93 * deep[..., None]
    return ground * (1 - share) + np.median(picture[sauce], axis=0) * share, deep


class Lump(NamedTuple):
    """One piece from above, on the crop's grid: its outline, and half its thickness squared."""
    mask: np.ndarray
    full: np.ndarray
    top: float
    low: float


def soft(mask):
    """A traced outline without its corners."""
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 4) > .5


def swell(mask, cm, step=2):
    """The square of a round height over an outline: a strip becomes a rod, and a disc a dome."""
    small = cv2.resize(mask.astype(np.float32), None, fx=1 / step, fy=1 / step, interpolation=cv2.INTER_AREA) > .5
    index = np.full(small.shape, -1)
    count = int(small.sum())
    index[small] = np.arange(count)
    rows, columns = [np.arange(count)], [np.arange(count)]
    values = [np.full(count, 4.)]
    for move in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        beside = np.roll(index, move, (0, 1))[small]
        there = beside >= 0
        rows.append(np.nonzero(there)[0])
        columns.append(beside[there])
        values.append(np.full(there.sum(), -1.))
    sheet = coo_matrix((np.concatenate(values), (np.concatenate(rows), np.concatenate(columns)))).tocsc()
    square = np.zeros(small.shape)
    square[small] = 2 * spsolve(sheet, np.full(count, (cm * step) ** 2))
    # Outside, it goes on down, so the surface cuts the outline at a clean angle.
    away = cv2.distanceTransform((~small).astype(np.uint8), cv2.DIST_L2, 5) * cm * step
    square = np.where(small, square, -away * np.sqrt(square.max()))
    whole = cv2.resize(square, mask.shape[::-1], interpolation=cv2.INTER_CUBIC)
    return cv2.GaussianBlur(whole, (0, 0), 2)


def settle(lump, support, frame, sink=.14, steep=.3, step=4):
    """The lowest tilted plane on which a piece touches what is below it and goes no deeper."""
    use = np.zeros_like(lump.mask)
    use[::step, ::step] = lump.mask[::step, ::step] & (lump.full[::step, ::step] > 0)
    row, column = np.nonzero(use)
    x, y = frame.place(np.stack((column, row), -1)).T
    below = lump.low * np.sqrt(lump.full[use])
    middle = np.average(x, weights=below), np.average(y, weights=below)
    limits = -np.column_stack((np.ones_like(x), x - middle[0], y - middle[1]))
    done = linprog((1, 0, 0), A_ub=limits, b_ub=-(support[use] - sink + below),
                   bounds=((None, None), (-steep, steep), (-steep, steep)))
    height, across, along = done.x
    rows, columns = np.indices(lump.mask.shape)
    x, y = np.moveaxis(frame.place(np.stack((columns, rows), -1)), -1, 0)
    return height + across * (x - middle[0]) + along * (y - middle[1])


def net(field):
    """The surface where a solid field crosses zero, as even small squares (naive surface nets)."""
    inside = field > 0
    corners = np.stack([inside[i:i - 1 or None, j:j - 1 or None, k:k - 1 or None]
                        for i in (0, 1) for j in (0, 1) for k in (0, 1)])
    cells = corners.any(0) & ~corners.all(0)
    index = np.full(cells.shape, -1)
    index[cells] = np.arange(cells.sum())
    place = np.argwhere(cells)
    total, hits = np.zeros((len(place), 3)), np.zeros(len(place))
    sides = [(a, tuple(int(n) for n in a + np.eye(3, dtype=int)[axis])) for axis in range(3)
             for a in (np.array(c) for c in np.ndindex(2, 2, 2)) if a[axis] == 0]
    for a, b in sides:
        p, q = place + a, place + b
        one, two = field[tuple(p.T)], field[tuple(q.T)]
        cross = (one > 0) != (two > 0)
        share = (one / np.where(cross, one - two, 1))[:, None]
        total[cross] += (p + (q - p) * share)[cross]
        hits += cross
    points = total / hits[:, None]
    faces = []
    for axis in range(3):
        one, two = np.moveaxis(inside, axis, 0)[:-1], np.moveaxis(inside, axis, 0)[1:]
        grid = np.moveaxis(index, axis, 0)
        change = (one != two)[:, 1:-1, 1:-1]
        i, j, k = np.nonzero(change)
        four = np.stack((grid[i, j, k], grid[i, j + 1, k], grid[i, j + 1, k + 1], grid[i, j, k + 1]), -1)
        # Across the middle axis the other two run the other way round.
        turned = one[:, 1:-1, 1:-1][change] != (axis == 1)
        four = np.where(turned[:, None], four, four[:, ::-1])
        faces += [four[:, :3], four[:, (0, 2, 3)]]
    return points, np.concatenate(faces)


def body(lump, height, shape, frame, step=.125):
    """The closed surface of a lump that rests at `height`, and which way each spot leans when smooth."""
    rows, columns = np.nonzero(lump.mask)
    low, high = frame.place(((columns.min(), rows.max()), (columns.max(), rows.min())))
    low, high = low - 4 * step, high + 4 * step
    x, y = np.arange(low[0], high[0], step), np.arange(low[1], high[1], step)
    spots = frame.spot(np.stack(np.meshgrid(x, y, indexing="ij"), -1))
    full, shift = solid.read(lump.full, spots), solid.read(height, spots) + solid.read(shape, spots)
    tall = np.sqrt(full.max())
    z = np.arange(-lump.low * tall - 4 * step, lump.top * tall + 4 * step, step)
    ratio = np.where(z > 0, lump.top, lump.low)
    field = full[..., None] - (z / ratio) ** 2
    slope = np.sqrt(sum(part ** 2 for part in np.gradient(field, step)))
    points, faces = net(field / np.maximum(slope, .3))
    points = points * step + (x[0], y[0], z[0])
    flat = frame.spot(points[:, :2])
    facing = solid.normals(points, faces)
    if (facing[:, 2] * points[:, 2]).sum() < 0:
        faces, facing = faces[:, ::-1], -facing
    points[:, 2] += solid.read(height, flat) + solid.read(shape, flat)
    return points, faces, facing


def peel(points, facing, half, frame):
    """Where on the skin a spot lies. The top is where the camera saw it, the sides are laid out flat."""
    lean = np.arccos(facing[:, 2].clip(-1, 1))
    first = np.arccos(LEAN)
    past = np.maximum(lean - first, 0)
    out = .62 * half * (past - np.where(past > 0, np.sin(lean) - np.sin(first), 0))
    flat = unit(facing[:, :2]) * (np.linalg.norm(facing[:, :2], axis=1) > .02)[:, None]
    return frame.spot(points[:, :2] + flat * np.minimum(out, RING * 1.15)[:, None])


def measured(high, masks, lumps, frame):
    """What the photograph tells of each top beyond its round shape: folds, joints and hollows."""
    found = []
    for mask, lump in zip(masks, lumps):
        use = cv2.erode(mask.astype(np.uint8), np.ones((9, 9))) > 0
        round_ = lump.top * np.sqrt(np.maximum(lump.full, 0))
        rows, columns = np.nonzero(use)
        terms = np.column_stack((round_[use], columns, rows, np.ones(len(rows))))
        found.append((use, round_, np.linalg.lstsq(terms, high[use], rcond=None)[0]))
    slope = np.median([fit[0] for *_, fit in found])
    shapes = []
    for (use, round_, fit), lump in zip(found, lumps):
        rows, columns = np.indices(use.shape)
        k = np.clip(fit[0], slope * .7, slope * 1.6)
        rest = (high - fit[1] * columns - fit[2] * rows) / k - round_
        rest = np.where(use, rest - np.median(rest[use]), 0)
        reach = .3 * np.sqrt(lump.full.max())
        rest = reach * np.tanh(rest / reach) * use
        share = skin.smooth(use.astype(float), 6)
        inner = np.clip(np.maximum(lump.full, 0) / (.35 * lump.full.max()), 0, 1)
        shapes.append(skin.smooth(rest, 6) / np.maximum(share, .15) * np.minimum(share * 1.4, 1) * inner)
    return shapes


def pack(shapes, cell=8):
    """Lays the skins on as few sheets as they need. Returns a sheet, a row and a column for each."""
    side = SHEET // cell
    sheets, places = [], {}
    order = sorted(range(len(shapes)), key=lambda i: -shapes[i].sum())
    for i in order:
        high, wide = (-(-n // cell) for n in shapes[i].shape)
        room = np.zeros((high * cell, wide * cell), np.uint8)
        room[:shapes[i].shape[0], :shapes[i].shape[1]] = shapes[i]
        room = cv2.dilate(room, np.ones((2 * GAP + 1,) * 2)).reshape(high, cell, wide, cell).max((1, 3)).astype(float)
        for sheet in range(len(sheets) + 1):
            if sheet == len(sheets):
                sheets.append(np.zeros((side, side)))
            free = np.argwhere(fftconvolve(sheets[sheet], room[::-1, ::-1], "valid") < .5)
            if len(free):
                row, column = free[0]
                sheets[sheet][row:row + high, column:column + wide] += room
                places[i] = sheet, row * cell, column * cell
                break
    return len(sheets), [places[i] for i in range(len(shapes))]


def heap(plans, masks, photo, high, frame, floor, most, name):
    """The pieces, lowest first, as surfaces with their materials."""
    plans = [PIECE | plan for plan in plans]
    lumps = [Lump(whole, swell(whole, frame.cm), plan["plump"], plan["under"])
             for plan, whole in zip(plans, map(soft, masks))]
    # Each hides what lies below it, so only the rest of it is in the photograph.
    masks = [lump.mask & ~np.any([one.mask for one in lumps[i + 1:]] or [np.zeros_like(lump.mask)], axis=0)
             for i, lump in enumerate(lumps)]
    shapes = measured(high, masks, lumps, frame)

    support, solids = floor.copy(), []
    for lump, shape in zip(lumps, shapes):
        height = settle(lump, support, frame)
        top = height + lump.top * np.sqrt(np.maximum(lump.full, 0)) + shape
        support = np.where(lump.mask, np.maximum(support, top), support)
        solids.append(body(lump, height, shape, frame))

    # Each piece gets its own stretch of skin, a little larger than the photograph shows it.
    colour = skin.unlit(photo, np.any([cv2.resize(m.astype(np.uint8), photo.shape[:2]) > 0 for m in masks], axis=0))
    skins, corners, areas = [], [], []
    ring = int(RING / frame.cm * FINER) + 2
    for i, (mask, lump) in enumerate(zip(masks, lumps)):
        large = [cv2.resize(m.astype(np.float32), photo.shape[:2], interpolation=cv2.INTER_LINEAR) > .5
                 for m in (mask, lump.mask)]
        area = cv2.dilate(large[1].astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * ring + 1,) * 2)) > 0
        rows, columns = np.nonzero(area)
        spot = np.s_[max(rows.min() - 1, 0):rows.max() + 2, max(columns.min() - 1, 0):columns.max() + 2]
        known = cv2.erode(large[0].astype(np.uint8), np.ones((9, 9)))[spot] > 0
        # Where pieces meet the photograph is dark. The forge makes that shade anew, so skin takes its place.
        inner = cv2.erode(known.astype(np.uint8), np.ones((33, 33))) > 0
        good = lit(colour[spot], known)
        skins.append(grow(colour[spot] * DEEPER, good | inner, area[spot], i, good=good))
        corners.append((spot[0].start, spot[1].start))
        areas.append(area[spot])
    count, places = pack(areas)
    sheets = np.zeros((count, SHEET, SHEET, 3))
    for one, area, (sheet, row, column) in zip(skins, areas, places):
        into = sheets[sheet, row:row + area.shape[0], column:column + area.shape[1]]
        into[area] = one[area]
    looks, crusts = [], []
    for sheet in sheets:
        empty = ~sheet.any(2)
        beside = np.dstack([solid.spread(sheet[..., i], ~empty, GAP * 2) for i in range(3)])
        # Far from any skin the sheet has a colour no food has, so nothing takes it for a bare plate.
        sheet[empty] = np.where(beside.any(2)[empty][:, None], beside[empty], BARE)
        light = skin.level(sheet)
        crust = (skin.smooth(light, 1.8) - skin.smooth(light, 11)) * .42
        crusts.append(crust.clip(-.1, .1))
        # What is still light once the lamps are out is nut or seed, and dry.
        rough = plans[0]["rough"] + .2 * (.4 - light) + .3 * np.clip((light - .5) / .15, 0, 1)
        # Red and dark is where the glaze lies thick. There it is nearly a liquid.
        strong = 1 - sheet[..., 1] / np.maximum(sheet[..., 2], 1)
        thick = skin.smooth(np.clip((strong - .55) / .2, 0, 1) * np.clip((.5 - light) / .15, 0, 1), 2)
        gleam = cv2.resize(skin.shine(rough.clip(.29, .62) * (1 - .16 * thick)), (SHEET // 2,) * 2, interpolation=cv2.INTER_AREA)
        looks.append(Material(1., (skin.crisp(sheet)[..., ::-1], skin.grain(np.zeros_like(light), sheet, fine=.9), gleam),
                              1., 1., .8))

    total = sum(len(faces) for _, faces, _ in solids)
    found = []
    loose = crumbs.found(photo)
    for (points, faces, facing), mask, lump, corner, (sheet, row, column) in zip(solids, masks, lumps, corners, places):
        half = np.sqrt(lump.full.max())
        def laid(points, facing):
            spots = peel(points, facing, half, frame) * FINER
            return spots - corner[::-1] + (column, row)
        points = points + facing * solid.read(crusts[sheet], laid(points, facing))[:, None]
        fewer, corners_ = solid.lighter(points, faces, int(most * len(faces) / total))
        # The smooth lean is carried over from the nearest spot of the full surface.
        near = cKDTree(points).query(fewer)[1]
        node, material = f"food_{name}", f"Pictured {name}{' below' * sheet}"
        found.append((node, material, solid.surface(fewer, corners_, laid(fewer, facing[near])), looks[sheet]))
        own = [one for one in loose if mask[tuple((one[0].mean(0) / FINER).astype(int)[::-1])]]
        extra = crumbs.raised(own, fewer, corners_, frame, FINER)
        if extra:
            places, tris, spots = extra
            found.append((node, material, solid.surface(places, tris, spots - corner[::-1] + (column, row)), looks[sheet]))
    return found
