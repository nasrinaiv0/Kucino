"""Straight-sided vessels by kind: a board, a box with walls, a tray and a frame, with soft corners.

They are built lying straight, as rect.py turned the photograph. Each gives back how high its
bare floor stands at every spot of the crop, for the food to lie on. Lengths are in centimetres.
"""
import numpy as np

import laid
import solid
import zaru
from model import Material

SIZE = laid.SIZE


def inside(plan, frame, inset=0.):
    """The spots of the crop that lie within the rim, `inset` centimetres in from it."""
    y, x = np.mgrid[:SIZE, :SIZE]
    spots = frame.place(np.stack((x, y), -1))
    corner = max(plan["corner"] - inset, 0)
    past = np.abs(spots) - (np.array(plan["size"]) / 2 - inset - corner)
    return np.hypot(*np.maximum(past, 0).transpose(2, 0, 1)) + np.minimum(past.max(-1), 0) < corner + 1e-9


def bare(plan, frame):
    """Where the vessel shows its floor, which is what goes on under the food."""
    if "strip" in plan:
        y = np.abs(np.mgrid[:SIZE, :SIZE][0] - SIZE / 2) * frame.cm
        return inside(plan, frame, .12) & (y < plan["size"][1] / 2 - plan["strip"] - .12)
    return inside(plan, frame, plan["wall"] + plan.get("lean", .3))


def pulled(plan, ring, corner, inset):
    """The rim's own line drawn `inset` centimetres further in. Corners get tighter, never crossed."""
    half = np.array(plan["size"]) / 2
    core = np.clip(ring, corner - half, half - corner)
    way = laid.unit(ring - core)
    small = max(corner - inset, .04)
    return np.clip(core, small + inset - half, half - small - inset) + small * way


def wall(plan, path, gap=.3):
    """Goes along the rim, following a path of (inset, height). Returns points, faces and insets."""
    corner = max(plan["corner"], .05)
    ring = laid.box(*plan["size"], corner, gap)
    rows = np.stack([np.column_stack((pulled(plan, ring, corner, i), np.full(len(ring), z))) for i, z in path])
    index = np.arange(rows[..., 0].size).reshape(rows.shape[:2])
    a, b, c, d = index[:-1], np.roll(index, -1, 1)[:-1], np.roll(index, -1, 1)[1:], index[1:]
    faces = np.concatenate((np.stack((a, b, c), -1).reshape(-1, 3), np.stack((a, c, d), -1).reshape(-1, 3)))
    return rows.reshape(-1, 3), faces, np.repeat([i for i, _ in path], len(ring))


def rounding(inset, high, out, up, r, steps=4):
    """A quarter turn of radius `r` round a corner of a path that goes up the outside and down the inside."""
    a = np.linspace(0, np.pi / 2, steps)
    if out:
        return [(inset + r - r * np.cos(b), high - r + r * np.sin(b)) for b in a]
    return [(inset - r + r * np.sin(b), high - r + r * np.cos(b)) for b in a]


def plain(points, faces, tone):
    return solid.surface(points, faces, np.zeros((len(points), 2)), np.broadcast_to(np.array(tone, float), (len(points), 3)).copy())


def floor(plan, frame, inset, level, gap):
    """The flat bottom of a vessel, dense enough to carry the shadow of what stands on it."""
    ring = pulled(plan, laid.box(*plan["size"], max(plan["corner"], .05), gap), max(plan["corner"], .05), inset)
    spots, faces, _ = laid.web([ring], gap, laid.away_from([ring], frame), frame)
    return np.column_stack((spots, np.full(len(spots), level))), faces, frame.spot(spots)


def moved(ring, x, y):
    return ring + np.array((x, y))


def board(plan, frame, add):
    """A slab of stone with a strip of wood along both long edges. All of it wears the photograph."""
    (wide, deep), high = plan["size"], plan["high"]
    strip = plan["strip"]
    level = np.full((SIZE, SIZE), high)
    for way in (1, -1):
        ring = moved(laid.box(wide, strip, .14, .5), 0, way * (deep - strip) / 2)
        add("vessel", "Bare wood", laid.shell([ring], level, 0 * level, frame, .5, .07, rows=2, sheet=False, rim=.12))
    ring = laid.box(wide - .06, deep - 2 * strip - .03, .06, .24)
    low = level - plan.get("sunk", .06)
    add("vessel", "Bare slate", laid.shell([ring], low, 0 * level + .06, frame, .3, .05, rows=2, sheet=False, rim=.1))
    return np.where(inside(plan, frame), low, 0)


def lacquer_box(plan, frame, add):
    """A box for rice: black lacquer outside and over the rim, red inside, on four low feet."""
    high, thick, r = plan["high"], plan["wall"], .16
    outer = [(.5, .7), (.05, .7), (0, .75)] + [(0, z) for z in np.linspace(1.5, high - .6, 4)]
    rim = rounding(0, high, True, 1, r) + rounding(thick, high, False, 1, r)
    points, faces, _ = wall(plan, outer + rim + [(thick, high - .24)])
    black = Material(.3, None, 1., 1., .8)
    shell = plain(points, faces, plan["outside"])
    # Lacquer mirrors the bright room above more toward its rim.
    shell.color *= np.interp(points[:, 2], (0, high * .55, high), (.75, .9, 1.35))[:, None]
    add("vessel", "Glazed black lacquer", shell, black)
    low = high - plan["fill"]
    points, faces, _ = wall(plan, [(thick, high - .24)] + [(thick + .03 * i, z) for i, z in
                                                          enumerate(np.linspace(high - .5, low - .5, 6))], .2)
    add("vessel", "Glazed red lacquer", plain(points, faces, plan["inside"]), Material(.3, None, 1., 1., .85))
    base = laid.box(plan["size"][0] - .8, plan["size"][1] - .8, plan["corner"] - .4, 1.)
    field = np.zeros((SIZE, SIZE))
    add("vessel", "Glazed black lacquer", plain(*laid.shell([base], field + .9, field + .69, frame, 0, .02, sheet=False)[:2],
                                               plan["outside"]))
    # The walls go down to the table at the corners only, with a low opening between two of them.
    ring = pulled(plan, laid.box(*plan["size"], plan["corner"], .3), plan["corner"], .02)
    half = np.array(plan["size"]) / 2 - plan.get("foot", 3.)
    for x in (-1, 1):
        for y in (-1, 1):
            part = ring[(ring * (x, y) > half).all(1)]
            part = part[np.argsort(np.arctan2(*(part - half * (x, y)).T[::-1]))]
            foot = laid.evened(np.vstack((part, half * (x, y))), .3)
            shape = laid.shell([foot], field + .8, field, frame, 0, .06, sheet=False)
            add("vessel", "Glazed black lacquer", plain(*shape[:2], plan["outside"]))
    return np.where(inside(plan, frame, thick), low, high)


def tray(plan, frame, add):
    """A low wooden tray with a wall all round. It wears the photograph, rim and floor."""
    high, thick, bottom, r = plan["high"], plan["wall"], .5, .07
    outer = [(.4, 0), (.1, 0), (.03, .03), (0, .1)] + [(0, z) for z in np.linspace(.4, high - .4, 4)]
    path = outer + rounding(0, high, True, 1, r) + rounding(thick, high, False, 1, r)
    path += [(thick + .02 * i, z) for i, z in enumerate(np.linspace(high - .3, bottom + .12, 5))]
    path += [(thick + .14, bottom + .03), (thick + .24, bottom)]
    points, faces, insets = wall(plan, path)
    # Every side wears the near one, which nothing covers in the photograph. At each corner the walk
    # along it turns back, so no seam shows. The outside wears the rim, folded down over the edge.
    down = np.maximum(high - points[:, 2], 0)
    worn = np.where(insets < .02, .08 + np.abs((down * .37 + .3) % .6 - .3), np.clip(insets, .08, .7 * thick))
    half = np.array(plan["size"]) / 2
    x, y = points[:, 0], points[:, 1]
    lying = half[1] - np.abs(y) < half[0] - np.abs(x)
    share = np.where(lying, x * np.where(y < 0, 1, -1) / half[0], y * np.where(x > 0, -1, 1) / half[1])
    spots = np.column_stack((share * (half[0] - worn), worn - half[1]))
    add("vessel", "Bare lacquer", (points, faces, frame.spot(spots)))
    add("vessel", "Bare lacquer", floor(plan, frame, thick + .24, bottom, plan.get("gap", .22)))
    return np.where(inside(plan, frame, thick + .2), bottom, np.where(inside(plan, frame), high, 0))


KINDS = {"board": board, "box": lacquer_box, "tray": tray, "frame": zaru.frame}
