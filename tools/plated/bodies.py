"""Every piece of a dish as a whole, solid body, also where its neighbour hides it.

`bodies` in a dish's plan names the outlines that parts.py found and says what kind of thing each is.
An outline is first completed under the pieces that lie on it. Then the body is written down as a
distance from its own skin, so it is round where food is round, has no seam and is closed all over,
and is turned into a surface. What it wears is told in coat.py.
"""
from dataclasses import dataclass, field

import cv2
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.signal import fftconvolve

import folds
import solid

SIZE = solid.SIZE
# What the kinds have in common. `high` over `wide` is how tall a piece is for its width. `round` is how
# far in from its outline its top starts to fall, as a share of half its width: 1 is a ball, .1 a coin.
KINDS = {
    "ball": dict(fit="oval", tall=.92, round=1., crag=.05, lean=0),
    "lump": dict(fit="hull", tall=.7, round=.9, crag=.07, lean=.6),
    "log": dict(fit="hull", tall=.85, round=1., crag=.04, lean=.8),
    "fish": dict(fit="hull", tall=.6, round=1., crag=.01, lean=.8, taper=1),
    "stick": dict(fit="box", tall=.72, round=.22, crag=.014, lean=1, brown=.4, edge=.16, rough=.46, fine=.6, grain=.7),
    "slab": dict(fit="hull", tall=.35, round=.25, crag=.03, lean=.8),
    "slice": dict(fit="oval", high=.35, round=.12, crag=.012, lean=1, side="rim"),
    "leaf": dict(fit="none", high=.07, round=.1, crag=.0, lean=0, side="rim", drape=1),
    "mound": dict(fit="none", crag=.05, lean=0, mound=1, calm=.5, gain=1.8),
    "prism": dict(fit="none", round=.05, crag=.004, lean=0, edge=.12, grain=.3, prism=1, fine=.35),
    "boat": dict(fit="hull", tall=.55, round=1., crag=.005, lean=.3, boat=1),
    "cup": dict(fit="oval", high=3., round=1., crag=0, lean=0, cup=1, rough=.2, fine=0, plain=1, rest=.5),
    "lug": dict(fit="none", high=1.1, round=1., crag=0, lean=0, lug=1, rough=.4, fine=0, plain=1),
    "paper": dict(fit="none", high=.03, round=.1, crag=0, lean=0, paper=1, first=1, rough=.72, fine=.8, calm=.55, photo=.15, micro=(.05, .35)),
    "pool": dict(fit="none", high=.22, round=.35, crag=.0, lean=0, drape=1, first=1, rough=.2, fine=.4, calm=.6),
}

# How a food looks close up: `rough` 0 is a mirror and 1 is chalk, `fine` is how strongly its grain is felt.
# `micro` is the size in cm and the strength of the grain that no photograph is sharp enough to show.
FINISH = {
    "fried": dict(rough=.62, fine=1.5, crag=.055, grain=.24, brown=.55, micro=(.11, .5)), "baked": dict(rough=.68, fine=1.3, crag=.025, grain=.3, brown=.4, micro=(.09, .4)),
    "crumb": dict(rough=.74, fine=1.4, crag=.03, grain=.12, brown=.35, micro=(.055, 1.1)),
    "chip": dict(rough=.42, fine=.5, crag=.012, grain=.8, brown=.4, micro=(.05, .2)),
    "meat": dict(rough=.46, fine=1.3, crag=.05, grain=.3, micro=(.1, .45)), "wet": dict(rough=.26, fine=.6), "glaze": dict(rough=.2, fine=.12, crag=.002, grain=.6),
    "cream": dict(rough=.42, fine=.15, crag=0, gain=2.2, soft=1, calm=.6), "matt": dict(rough=.7, fine=1., micro=(.09, .3)), "raw": dict(rough=.36, fine=.7, crag=.008),
}


@dataclass
class Body:
    name: str
    one: dict
    seen: np.ndarray            # where the photograph shows it
    whole: np.ndarray           # its full outline
    base: np.ndarray = None     # what it stands on, in centimetres
    top: np.ndarray = None
    points: np.ndarray = None
    faces: np.ndarray = None
    more: dict = field(default_factory=dict)


def even(mask, reach=3.):
    """The largest part of an outline, without its smallest steps."""
    soft = (cv2.GaussianBlur(mask.astype(np.float32), (0, 0), reach) > .5).astype(np.uint8)
    count, names, stats, _ = cv2.connectedComponentsWithStats(soft)
    if count < 2:
        return mask
    return names == 1 + int(np.argmax(stats[1:, 4]))


def line_of(mask):
    lines, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(lines, key=len)[:, 0].astype(np.float32)


def oval(mask, over):
    """The round shape a cut outline was part of, read from the stretch of edge that nothing covers."""
    line = line_of(mask)
    near = cv2.dilate(over.astype(np.uint8), np.ones((9, 9)))[line[:, 1].astype(int), line[:, 0].astype(int)] > 0
    free = line[~near] if (~near).sum() > .35 * len(line) else line
    keep = np.ones(len(free), bool)
    for _ in range(12):
        x, y = free[keep].T
        a, b, c = np.linalg.lstsq(np.column_stack((2 * x, 2 * y, np.ones_like(x))), x * x + y * y, rcond=None)[0]
        r = np.sqrt(max(c + a * a + b * b, 1))
        gap = np.abs(np.hypot(free[:, 0] - a, free[:, 1] - b) - r)
        keep = gap < max(2., np.quantile(gap, .7))
    whole = np.zeros((SIZE, SIZE), np.uint8)
    if near.mean() < .3 and len(line) > 20:
        cv2.ellipse(whole, cv2.fitEllipse(cv2.convexHull(line)), 1, -1)
    elif r < SIZE / 4:
        cv2.circle(whole, (int(a), int(b)), int(r), 1, -1)
    return whole > 0


def box(mask):
    corners = cv2.boxPoints(cv2.minAreaRect(line_of(mask)))
    return cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [corners.round().astype(np.int32)], 1) > 0


def hull(mask):
    return cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [cv2.convexHull(line_of(mask)).astype(np.int32)], 1) > 0


def completed(one, mask, over):
    """The outline with what a neighbour hides of it. Nothing is added where the photograph shows it ends."""
    fit = one["fit"]
    if one.get("mound"):
        return even(mask, 5.)
    if fit == "none":
        return even(mask, 1.6)
    if one.get("cup"):
        return oval(mask, over & ~mask)
    whole = oval(mask, over & ~mask) if fit == "oval" else box(mask) if fit == "box" else hull(mask)
    hidden = cv2.morphologyEx((over | mask).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9))) > 0
    return even(mask | (whole & hidden), 2. if fit == "box" else 3.)


def flooded(mask, lying):
    """A sauce goes on under what lies in it, up to where a round piece meets the plate."""
    whole, every = mask.copy(), mask.copy()
    near = deep(~mask)
    for kind, one in lying:
        every |= one
        if (near[one] < 8).sum() > 60:
            whole |= one if KINDS.get(kind, {}).get("round", 0) > .5 else one & (near < 40)
    every = cv2.morphologyEx(every.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((25, 25))) > 0
    whole = cv2.morphologyEx(whole.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41))) > 0
    return even(mask | (whole & every & (deep(every) > 20)), 9)


def deep(mask):
    """How far inside its outline each place is, in pixels."""
    return cv2.distanceTransform(np.pad(mask, 2).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)[2:-2, 2:-2]


def pillowed(mask, p=5):
    """How far inside each place is, without the ridges that a plain distance has where two sides are equally near.

    Every spot of the outline pushes, the near ones much more than the far ones, so a rice cake is round all over."""
    rows, columns = np.nonzero(mask)
    margin = 4
    top, left = max(rows.min() - margin, 0), max(columns.min() - margin, 0)
    small = mask[top:rows.max() + margin + 1, left:columns.max() + margin + 1]
    edge = (cv2.dilate(small.astype(np.uint8), np.ones((3, 3))) > 0) & ~small
    high, wide = small.shape
    y, x = np.mgrid[-high + 1:high, -wide + 1:wide]
    push = fftconvolve(edge.astype(float), (x * x + y * y + .3) ** (-p / 2.), mode="same" if edge.shape == y.shape else "full")
    push = push[high - 1:2 * high - 1, wide - 1:2 * wide - 1]
    # Along a straight edge this gives the plain distance.
    far = (np.maximum(push, 1e-12) / (4 / 3)) ** (-1 / (p - 1.))
    plain = deep(small)
    result = np.zeros(mask.shape, np.float32)
    result[top:top + high, left:left + wide] = np.where(small, far * plain.max() / max(far[small].max(), 1e-6), 0)
    return result


def relief(one, body, tall, frame):
    """The folds and knobs of a piece as they were measured, in centimetres up and down from its even form.

    `relief` in the plan is how far its lowest folds lie under its highest knobs. Nothing is measured where a
    neighbour hides the piece, so there it goes over into its even form."""
    seen = body.seen.astype(np.float32)
    if not one.get("relief") or seen.sum() < 60:
        return np.zeros((SIZE, SIZE), np.float32)
    blur = lambda f, s: cv2.GaussianBlur(f.astype(np.float32), (0, 0), s)
    wide = max(6., deep(body.whole).max() * one.get("relief_wide", .8))
    even = blur(tall * seen, wide) / np.maximum(blur(seen, wide), 1e-3)
    fine = blur(tall * seen, 1.3) / np.maximum(blur(seen, 1.3), 1e-3)
    field = (fine - even) * seen
    low, top = np.quantile(field[body.seen], (.04, .96))
    # Nothing towers: what lies past the usual range is bent back into it.
    field = np.tanh((field - (low + top) / 2) / max(top - low, 1e-6) * 1.6) / 1.6 * one["relief"]
    return blur(field * blur(seen, 4), 1.) * body.whole


def order(found, high):
    """From the bottom up. A piece whose hidden part runs under another lies below it."""
    count = len(found)
    size = [b.seen.sum() for b in found]
    tall = [np.median(high[b.seen]) if b.seen.any() else 0 for b in found]
    # How much speaks for `i` lying on `j`: the part of `j` that must go on under it.
    on = np.zeros((count, count))
    for i in range(count):
        for j in range(count):
            if i != j:
                on[i, j] = (found[j].whole & found[i].seen & ~found[j].seen).sum() / max(min(size[i], size[j]), 1)
    on = np.where(on > .02, np.maximum(on - on.T, 0), 0)
    for i, body in enumerate(found):
        for j, other in enumerate(found):
            step = [b.one.get("step_up", -99 if b.one.get("first") else 0) for b in (body, other)]
            if step[0] != step[1]:
                on[i, j] = 1e3 if step[0] > step[1] else 0
    done, left = [], set(range(count))
    while left:
        rest = list(left)
        # Where outlines contradict each other, the least contradicted piece comes first.
        pick = min(rest, key=lambda i: (round(on[i, rest].sum(), 2), tall[i]))
        done.append(pick)
        left.discard(pick)
    return [found[i] for i in done]


def stood(body, ground, tall, frame, level):
    """Where the body rests and how high its top is. A stiff piece lies on what is under it, and leans as that does."""
    one, whole = body.one, body.whole
    away = deep(whole)
    half = max(away.max(), 1.)
    if one.get("smooth"):
        away = away * (1 - one["smooth"]) + pillowed(whole) * one["smooth"]
    core = away > .3 * half
    rows, columns = np.nonzero(core)
    under = ground[core]
    y, x = np.mgrid[:SIZE, :SIZE]
    if one.get("drape"):
        weight = cv2.GaussianBlur(whole.astype(np.float32), (0, 0), 7)
        body.base = cv2.GaussianBlur(np.where(whole, ground, 0).astype(np.float32), (0, 0), 7) / np.maximum(weight, 1e-3)
        body.base = body.base + .02
    elif one["lean"] and "at" not in one:
        a = np.column_stack((columns - columns.mean(), rows - rows.mean(), np.ones(len(rows))))
        slope = np.linalg.lstsq(a, under, rcond=None)[0][:2] / frame.cm * one["lean"]
        slope *= min(1, .45 / max(np.hypot(*slope), 1e-6))
        plane = ((x - columns.mean()) * slope[0] + (y - rows.mean()) * slope[1]) * frame.cm
        body.base = plane + np.quantile(under - plane[core], one.get("rest", .7))
    else:
        body.base = np.full((SIZE, SIZE), one["at"] + level if "at" in one else np.quantile(under, one.get("rest", .35)))
    if one.get("mound"):
        most = one["high"]
        if one.get("soft"):
            tall = cv2.GaussianBlur(tall.astype(np.float32), (0, 0), 1.8)
        rise = np.maximum(tall - np.quantile(tall[whole], .02), 0)
        rise = rise * most / max(np.quantile(rise[whole], .97), 1e-6)
        slope = np.sin(np.clip(away * frame.cm / (most * one.get("slope", .8)), 0, 1) * np.pi / 2) ** .8
        rise = np.minimum(np.maximum(rise, most * one.get("full", .35)), most * 1.25) * slope
        body.top = np.where(whole, body.base + rise, -9)
        body.more["half"] = half
        return
    if "sink" in one:
        # What swims in a soup or a stew shows only its upper part.
        deepest = one["high"] if "high" in one else 2 * half * frame.cm * one.get("tall", .6)
        body.base = np.full((SIZE, SIZE), np.quantile(under, .5)) - deepest * one["sink"]
        if one["lean"] and "tip" in one:
            body.base += ((x - columns.mean()) * one["tip"][0] - (y - rows.mean()) * one["tip"][1]) * frame.cm
    if "tip" in one and "sink" not in one:
        # A slice that leans on its neighbour: it rises along `tip`, and its low side stays where it lay.
        lean = ((x - columns.mean()) * one["tip"][0] - (y - rows.mean()) * one["tip"][1]) * frame.cm
        body.base = body.base + lean - np.quantile(lean[whole], .03)
    if "curl" in one:
        body.base = body.base + folds.curled(one["curl"], whole, frame)
    if "frill" in one:
        body.base = body.base + folds.frilled(one["frill"], whole, frame)
    wide = cv2.dilate(away.astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(half) | 1,) * 2)) if one.get("taper") else np.full((SIZE, SIZE), half)
    if one.get("taper"):
        wide = cv2.GaussianBlur(np.where(whole, wide, 0).astype(np.float32), (0, 0), half * .3) / np.maximum(cv2.GaussianBlur(whole.astype(np.float32), (0, 0), half * .3), 1e-3)
    thick = np.full((SIZE, SIZE), one["high"]) if "high" in one and not one.get("taper") else 2 * wide * frame.cm * one.get("tall", .6)
    if "high" in one and one.get("taper"):
        thick = thick * one["high"] / max(thick[whole].max(), 1e-6)
    if "flap" in one:
        body.base = body.base - folds.sunk(one["flap"], thick, whole, frame)
    fall = np.maximum(wide * one["round"], 1.)
    side = np.clip(1 - away / fall, 0, 1)
    body.more.update(half=half, thick=thick, fall=fall, away=away)
    body.top = np.where(whole, body.base + thick * (1 if one.get("boat") else .5 + .5 * np.sqrt(1 - side ** 2)), -9)
    if one.get("relief"):
        body.more["relief"] = relief(one, body, tall, frame)
        body.top = np.where(whole, body.top + body.more["relief"], -9)
    if one.get("cup"):
        # What it holds lies on its filling, not on its floor.
        body.top = np.where(whole, body.base + np.where(away * frame.cm > one.get("wall", .3) + .1, one["high"] * one.get("full", .6), one["high"]), -9)


def noise(seed=5, size=48):
    """A block of soft random numbers that repeats in every direction."""
    block = np.random.default_rng(seed).normal(size=(size,) * 3)
    wave = np.fft.fftn(block)
    f = np.sqrt(sum(np.square(np.meshgrid(*[np.fft.fftfreq(size)] * 3, indexing="ij"))))
    block = np.real(np.fft.ifftn(wave * np.exp(-(f / .22) ** 2)))
    return block / block.std()


BLOCK = noise()


def rough_at(places, scale, seed):
    spots = places / scale * 4 + np.random.default_rng(seed).uniform(0, 48, 3)
    return map_coordinates(BLOCK, spots.reshape(-1, 3).T, order=1, mode="grid-wrap").reshape(places.shape[:-1])


def net(value, start, step):
    """The surface where `value` is nothing: one corner in every cell that the surface crosses."""
    inside = value < 0
    shape = np.array(value.shape) - 1
    cell = [inside[a:a + shape[0], b:b + shape[1], c:c + shape[2]] for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    count = np.sum(cell, 0)
    crossed = (count > 0) & (count < 8)
    where = np.argwhere(crossed)
    index = np.full(shape, -1)
    index[crossed] = np.arange(len(where))
    total, number = np.zeros((len(where), 3)), np.zeros(len(where))
    faces = []
    for axis in range(3):
        one, two = [(axis + 1) % 3, (axis + 2) % 3]
        for b in (0, 1):
            for c in (0, 1):
                at = where.copy()
                at[:, one] += b
                at[:, two] += c
                far = at.copy()
                far[:, axis] += 1
                p, q = value[tuple(at.T)], value[tuple(far.T)]
                cut = (p < 0) != (q < 0)
                share = p[cut] / (p[cut] - q[cut])
                spot = at[cut].astype(float)
                spot[:, axis] += share
                total[cut] += spot
                number[cut] += 1
        low = [slice(None)] * 3
        low[axis] = slice(0, -1)
        high = [slice(None)] * 3
        high[axis] = slice(1, None)
        a, b = inside[tuple(low)], inside[tuple(high)]
        edge = np.argwhere(a != b)
        edge = edge[(edge[:, one] > 0) & (edge[:, two] > 0) & (edge[:, one] < shape[one]) & (edge[:, two] < shape[two])]
        out = a[tuple(edge.T)]
        ring = []
        for b, c in ((1, 1), (0, 1), (0, 0), (1, 0)):
            at = edge.copy()
            at[:, one] -= b
            at[:, two] -= c
            ring.append(index[tuple(at.T)])
        ring = np.stack(ring, 1)
        ring[~out] = ring[~out][:, ::-1]
        faces += [ring[:, [0, 1, 2]], ring[:, [0, 2, 3]]]
    return total / number[:, None] * step + start, np.concatenate(faces)


def made(body, frame, detail, seed):
    """The body's surface. Coordinates are centimetres on the table."""
    one, whole = body.one, body.whole
    rows, columns = np.nonzero(whole)
    size = body.more["half"] * frame.cm
    step = one.get("step", float(np.clip(size / 16, .045, .075)))
    flat = min(step, .024) if one.get("high", 1) < .2 else step
    low, high = frame.place(np.array([[columns.min(), rows.max()], [columns.max(), rows.min()]])) + np.array([[-3], [3]]) * step
    if one.get("lace"):
        # The lace stands out past the outline.
        far = 1.5 * (one["lace"].get("reach", .42) if isinstance(one["lace"], dict) else .42)
        low, high = low - far, high + far
    bottom, top = body.base[whole].min() - .25, body.top[whole].max() + .3
    axes = [np.arange(a, b, s) for a, b, s in ((low[0], high[0], step), (low[1], high[1], step), (bottom, top, flat))]
    across, up = np.meshgrid(axes[0], axes[1], indexing="ij")
    spots = frame.spot(np.stack((across, up), -1))
    take = lambda f: solid.read(cv2.GaussianBlur(f.astype(np.float32), (0, 0), .8), spots)[..., None]
    z = axes[2][None, None]
    base = take(body.base)
    if one.get("mound"):
        lying = cv2.GaussianBlur(np.where(whole, body.top, body.base - .3).astype(np.float32), (0, 0), 1.6)
        tall = take(lying)
        slope = np.sqrt(1 + sum(np.square(g) for g in np.gradient(tall[..., 0], step)))[..., None]
        value = np.maximum((z - tall) / slope, base - .15 - z)
    else:
        fine = one["fit"] == "box"
        signed = body.more["away"] - deep(~whole) + .5
        signed = cv2.GaussianBlur(signed.astype(np.float32), (0, 0), 1.2 if fine else 2.)
        thick, fall = take(body.more["thick"]), take(body.more["fall"])
        if one.get("cup"):
            tall, wide = one["high"], size
            out = wide - take(signed) * frame.cm
            up = np.clip((z - base) / tall, 0, 1)
            outer = wide * (one.get("foot", .66) + (1 - one.get("foot", .66)) * np.sqrt(up))
            wall = one.get("wall", .3)
            hollow = np.maximum(out - outer + wall, base + .5 - z)
            value = np.maximum(np.maximum(out - outer, base - z), z - base - tall)
            value = np.maximum(value, -hollow)
            value = -np.log(np.exp(-value / .05) + np.exp(-(value + .06) / .05)) * .05 + .02
        away = solid.read(signed, spots)[..., None]
        if "relief" in body.more:
            # The folds are pressed into the upper part. The foot of the piece stays where it stands.
            z = z - take(body.more["relief"]) * np.clip((z - base) / thick * 1.25 - .1, 0, 1)
        side = 1 - away / fall                                      # 0 where the top is flat, 1 on the outline
        middle = (z - base - thick / 2) / (thick / 2)
        soft = np.minimum(fall * frame.cm, thick / 2)
        if one.get("cup"):
            pass
        elif one.get("boat"):                                       # Half of a round fruit, its cut face up.
            low = np.minimum((z - base - thick) / thick, 0)
            value = (np.sqrt(np.maximum(side, 0) ** 2 + low ** 2) - 1) * np.minimum(fall * frame.cm, thick)
            lid = z - base - thick + .05 * np.clip(side, 0, 1) ** 4
            value = np.log(np.exp(value / .06) + np.exp(lid / .06)) * .06
        elif one["round"] < .5:                                       # A flat top, a straight side and a soft edge between.
            r = np.minimum(soft, one.get("edge", .16))
            q = np.stack(np.broadcast_arrays(r - away * frame.cm, np.abs(z - base - thick / 2) - thick / 2 + r))
            value = np.linalg.norm(np.maximum(q, 0), axis=0) + np.minimum(q.max(0), 0) - r
        else:
            value = (np.sqrt(np.maximum(side, 0) ** 2 + middle ** 2) - 1) * soft
            value = np.maximum(value, np.where(side > 1, (side - 1) * fall * frame.cm, value))
    if "flap" in one:
        value = folds.opened(value, one, whole, spots, z, base, thick, frame, seed)
    if "hollow" in body.more:
        # A bite or a cut goes down into the piece.
        where, down = body.more["hollow"]
        inner = solid.read(cv2.GaussianBlur((deep(where) - deep(~where)).astype(np.float32), (0, 0), 1.5), spots)[..., None] * frame.cm
        value = np.maximum(value, np.minimum(inner, z - take(np.where(whole, body.top, 0)) + down * np.clip(inner / (down * .7), 0, 1)))
    near = np.abs(value) < .5
    if one["crag"]:
        places = np.stack(np.broadcast_arrays(across[..., None], up[..., None], z), -1)[near]
        grain = one.get("grain", .5)
        bump = rough_at(places, grain * 2.2, seed) * .6 + rough_at(places, grain, seed + 1) * .5 + rough_at(places, grain * .45, seed + 2) * .3
        facing = np.clip((places[:, 2] - np.broadcast_to(base, value.shape)[near]) / .6, 0, 1)
        shown = np.broadcast_to(take(detail * body.seen), value.shape)[near]
        value = np.broadcast_to(value, np.broadcast_shapes(value.shape, near.shape)).copy()
        value[near] -= one["crag"] * bump + one.get("gain", 1.) * shown * facing
    if one.get("lace"):
        body.more["field"] = np.broadcast_to(value, [len(a) for a in axes]).astype(np.float32), [a[0] for a in axes], (step, step, flat)
        body.more["spans"] = [a[-1] - a[0] for a in axes]
    body.points, body.faces = net(value, np.array([a[0] for a in axes]), np.array((step, step, flat)))
    return body


def heap(one, region, ground, photo, frame, masks, seed=3):
    """Many small round things in a pile. Each stands where the photograph shows one, and more lie under them."""
    r = one["size"] / 2
    reach = r / frame.cm
    light = photo.max(2).astype(np.float32)
    score = cv2.GaussianBlur(light, (0, 0), reach * .45) - cv2.GaussianBlur(light, (0, 0), reach * 1.1)
    spots = [tuple(np.argwhere(m).mean(0)[::-1]) for m in masks if .35 < m.sum() / (np.pi * reach ** 2) < 1.9]
    score[~region] = -1e9
    for y, x in np.dstack(np.unravel_index(np.argsort(-score.ravel())[:region.sum()], score.shape))[0]:
        if all(np.hypot(x - a, y - b) > 1.42 * reach for a, b in spots):
            spots.append((x, y))
    away, floor = deep(region) * frame.cm, float(np.median(ground[region]))
    most = one["high"] - 2 * r
    lift = lambda d: most * np.sin(np.clip(d / max(most * 1.3, .1), 0, 1) * np.pi / 2) ** .8 if most > 0 else 0 * d
    pick = np.random.default_rng(seed)
    balls = [(*frame.place(np.array(s, float)), floor + r + float(lift(solid.read(away, np.array([s]))[0])) + pick.uniform(-.15, .1) * r) for s in spots]
    rows, columns = np.nonzero(region)
    for layer in np.arange(floor + r * .9, floor + most + r, r * 1.6):
        for i in pick.permutation(len(rows))[:1500]:
            if lift(away[rows[i], columns[i]]) + floor + r * .4 < layer - r * .6:
                continue
            place = (*frame.place(np.array((columns[i], rows[i]), float)), layer)
            if min(np.linalg.norm(np.subtract(place, b)) for b in balls) > 1.5 * r:
                balls.append(place)
    return [(b, r * pick.triangular(.62, 1.04, 1.2)) for b in balls], floor + np.where(region, lift(away) + r * .9, -9)
