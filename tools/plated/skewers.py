"""Chunks of meat on flat steel skewers, laid over a round flatbread on a tray.

Every chunk is a closed solid with the outline the photograph shows. Its top wears the photograph where
it was taken. Its sides, which no picture from above shows, wear a skin laid from patches of the same
meat (wrap.py), so nothing is drawn out. A skewer is a flat bar, turned about itself where its handle is
twisted, that ends in a loop; its steel is read off the photograph along its own line.
"""
import cv2
import numpy as np

import skin
import solid
from marks import grown, onto
from model import noise
from over import Frame, cut, far_in, lines, part, pictures, raised, ringed, slab, thrown
from wrap import sheets

SIZE = skin.SIZE
STRIP, REACH = 40, 10      # one skewer in the picture of the steel: rows, and photograph dots from its line
AROUND = .95    # how far the skin of a chunk of meat goes on past its top
WIDE, THICK, WIRE = .62, .17, .15


class Near(Frame):
    """The places of a closer look, in the same centimetres as the whole dish."""

    def __init__(self, plan, circle):
        x, y, half = circle
        cm = plan["radius"] / plan["circle"][2]
        super().__init__(half * cm, 1, (-(x - plan["circle"][0]) * cm, -(plan["circle"][1] - y) * cm))


class Row:
    """One skewer: its line on the photograph, and how high it lies from its loop to its tip."""

    def __init__(self, one, plan):
        self.one, self.cm = one, plan["radius"] / plan["circle"][2]
        self.middle = np.array(plan["circle"][:2], float)
        self.grip, self.tip = np.array(one["grip"], float), np.array(one["tip"], float)
        self.long = np.linalg.norm(self.tip - self.grip)
        self.way = (self.tip - self.grip) / self.long

    def place(self, spots):
        spots = np.asarray(spots, float) - self.middle
        return np.stack((spots[..., 0], -spots[..., 1]), -1) * self.cm

    def at(self, x):
        """How far along the line an x of the photograph lies."""
        return (np.asarray(x, float) - self.grip[0]) / self.way[0]

    def high(self, s):
        return np.interp(s, self.at(np.array(self.one["high"], float)[:, 0]), np.array(self.one["high"], float)[:, 1])

    def across(self, places):
        """Places in centimetres as distances along and across the line, in centimetres."""
        away = np.asarray(places, float) - self.place(self.grip)
        way = self.way * (1, -1)
        return away @ way, away @ np.array((-way[1], way[0]))


def chunk(mask, middle, half, frame, gap=.19, edge=.5, power=2.9, crown=.13, bumps=None, fold=9., seat=None, uneven=0.,
          sheet=None, around=AROUND):
    """A lump with a flat top and round edges. Its sides wear its own top, folded down over the edge no
    further in than `fold` centimetres, or what goes on for `around` centimetres round its top on a `sheet` of its own (wrap.py).
    `seat` rounds the edge it stands on by less, and `uneven` roughens the sides, in centimetres."""
    edges = [max(lines(mask, frame, gap, 1.6), key=len)]
    deepest = far_in(mask, frame).max()
    edge = min(edge, deepest * .9)
    flat, faces, deep, rim = cut(edges, frame, gap, [edge * k for k in (.025, .09, .2, .36, .58, .85)])
    spots = frame.spot(flat)
    # The widest line is the edge itself, whatever the pixels say: a hair's breadth there is a long way down.
    deep = np.append(np.zeros(rim), deep[rim:])
    lift = (1 - (1 - np.clip(deep / edge, 0, 1)) ** power) ** (1 / power)
    # The way round the edge, from where the top begins to turn, as deep as the photograph is good.
    d = np.linspace(0, edge, 200)
    up = np.linalg.norm(np.diff(np.column_stack((d, half * (1 - (1 - d / edge) ** power) ** (1 / power))), axis=0), axis=1)
    walk = np.append(0, np.cumsum(up))
    walk = np.interp(crown, d, walk) - walk
    most = min(max(deepest * .85 - crown, .2), fold)

    def back(far):
        """Inward and out again, as a strip of cloth folded over and over."""
        return crown + most - np.abs(most - np.mod(far, 2 * most))
    # Straight in from each side, and turning only round the corners: towards one point, the sides would
    # squeeze their picture into streaks. Towards the nearest inner line, it would swirl.
    inner = cv2.convexHull(np.argwhere(far_in(mask, frame) > deepest * .6)[:, ::-1].astype(np.int32))[:, 0].astype(float)
    ring = np.vstack([a + (b - a) * np.linspace(0, 1, 40, endpoint=False)[:, None] for a, b in zip(inner, np.roll(inner, -1, 0))])
    inward = ring[((spots[:, None] - ring[None]) ** 2).sum(-1).argmin(1)] - spots
    core = np.array([cv2.pointPolygonTest(inner.astype(np.float32), tuple(map(float, p)), False) >= 0 for p in spots])
    inward[core] = ring.mean(0) - spots[core]
    inward /= np.maximum(np.linalg.norm(inward, axis=1), 1e-6)[:, None]
    down = [np.maximum(np.interp(deep, d, walk), 0), walk[0] + np.interp(deep, d, walk[0] - walk) + np.maximum(deep - edge, 0)]
    if sheet:
        # Out from the edge of the top, down to the plate. Where the sheet is too small for that, it turns
        # back at the widest line of the lump: anywhere else, the turn would show as a smear.
        most = around - .06
        if most > 1.4 * walk[0]:
            far = [np.minimum(f * min(1, most / (2 * walk[0])), most) for f in down]
        else:
            far = [(walk[0] - np.abs(walk[0] - np.minimum(f, 2 * walk[0]))) * min(1, most / walk[0]) for f in down]
        way = [np.where((deep > crown) & (i == 0), 0, deep - crown + f) for i, f in enumerate(far)]
        read = [sheet(spots - inward * (far / frame.cm)[:, None]) for far in way]
    else:
        way = [np.where((deep > crown) & (i == 0), 0, back(far * .85) - deep) for i, far in enumerate(down)]
        read = [spots + inward * (far / frame.cm)[:, None] for far in way]
    top = middle + half * lift + (0 if bumps is None else solid.read(bumps, spots)) * np.clip(lift * 1.4 - .4, 0, 1)
    low = middle - half * (lift if seat is None else np.where(np.arange(len(flat)) < rim, 0,
                                                              (1 - (1 - np.clip(deep / seat, 0, 1)) ** power) ** (1 / power)))
    under = np.arange(len(flat))
    under[rim:] += len(flat) - rim
    points = np.vstack((np.column_stack((flat, top)), np.column_stack((flat, low))[rim:]))
    both = np.vstack((faces, under[faces][:, ::-1]))
    facing = solid.normals(points, both)
    facing[np.linalg.norm(facing, axis=1) < .5] = (0, 0, 1)
    if uneven:
        share = 1 - .7 * np.clip(facing[:, 2], 0, 1)
        points = points + facing * (uneven * share * (noise(points, .6) + .3 * noise(points, .34, 3)))[:, None]
        facing = solid.normals(points, both)
        facing[np.linalg.norm(facing, axis=1) < .5] = (0, 0, 1)
    return part(points, facing, np.vstack((read[0], read[1][rim:])), both)


def bar(path, turn, wide, thick, side, along):
    """A bar swept along `path`. `turn` leans it about its own line. Its picture is read at `along`, and
    across its width, so both faces and both edges wear the same strip."""
    path = np.asarray(path, float)
    way = np.gradient(path, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    flat = np.cross((0, 0, 1), way)
    flat /= np.linalg.norm(flat, axis=1)[:, None]
    up = np.cross(way, flat)
    c, s = np.cos(turn)[:, None], np.sin(turn)[:, None]
    flat, up = flat * c + up * s, up * c - flat * s
    # A flat bar has narrow chamfers; a wire is as round as eight corners make it.
    k = .29 + .71 * np.clip((wide / thick - 1.15) / 1.6, 0, 1)[:, None] * .82
    x = np.concatenate((k, 0 * k, -k, -np.ones_like(k), -np.ones_like(k), -k, 0 * k, k, np.ones_like(k), np.ones_like(k)), 1)
    z = np.concatenate((np.ones_like(k),) * 3 + (.45 * np.ones_like(k), -.45 * np.ones_like(k)) + (-np.ones_like(k),) * 3
                       + (-.45 * np.ones_like(k), .45 * np.ones_like(k)), 1)
    ring = path[:, None] + flat[:, None] * (x * wide[:, None] / 2)[..., None] + up[:, None] * (z * thick[:, None] / 2)[..., None]
    count, sides = ring.shape[:2]
    points = np.vstack((ring.reshape(-1, 3), path[:1], path[-1:]))
    index = np.arange(count * sides).reshape(count, sides)
    a, b, p, q = index[:-1], np.roll(index[:-1], -1, 1), np.roll(index[1:], -1, 1), index[1:]
    faces = np.vstack((np.stack((a, b, p), -1).reshape(-1, 3), np.stack((a, p, q), -1).reshape(-1, 3),
                       np.stack((np.roll(index[0], -1), index[0], np.full(sides, count * sides)), -1),
                       np.stack((index[-1], np.roll(index[-1], -1), np.full(sides, count * sides + 1)), -1)))
    if np.einsum("i,i", np.cross(points[faces[0, 1]] - points[faces[0, 0]], points[faces[0, 2]] - points[faces[0, 0]]),
                 points[faces[0, 0]] - path[0]) < 0:
        faces = faces[:, ::-1]
    v = side + x * (REACH - 2.5) * 1.5 * np.clip(wide / WIDE, .3, 1)[:, None]
    spots = np.stack((np.repeat(along[:, None], sides, 1), v), -1).reshape(-1, 2)
    spots = np.vstack((spots, (along[0], side), (along[-1], side)))
    return solid.Surface(points, solid.normals(points, faces), np.full(points.shape, 255.), spots / SIZE, faces)


def there(value, low, high):
    """Back and forth between two ends, so a clean stretch of steel can serve a longer one."""
    span = high - low
    return low + span - np.abs(span - np.mod(value - low, 2 * span))


def skewer(row, number):
    """A skewer with its loop, twisted handle, flat shaft and pointed blade."""
    one = row.one
    x, y, r = one["loop"]
    under_ = one["bend"] == "under"
    first, last = np.deg2rad((62, 318)) if under_ else np.deg2rad((-55, -292))
    a = np.linspace(first, last, 26)
    rim = np.column_stack((x + r * np.cos(a), y + r * np.sin(a)))
    neck = row.grip + row.way * np.array((0, 9))[:, None]
    loop = np.vstack((np.array(one["end"], float)[None], rim[::-1], neck))
    for _ in range(2):
        loop[1:-1] = (loop[:-2] + 2 * loop[1:-1] + loop[2:]) / 4
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(loop, axis=0), axis=1)))
    even = np.linspace(0, walk[-1], 40)[:-1]
    loop = np.column_stack([np.interp(even, walk, loop[:, i]) for i in (0, 1)])
    twist, clean, grip, (low, high_) = (row.at(one[key]) for key in ("twist", "shaft", "handle", "hidden"))
    # A corner stands wherever the picture of the steel folds or jumps.
    s = np.concatenate((np.linspace(9, twist[0], 6, endpoint=False), np.linspace(*twist, 46, endpoint=False),
                        (twist[1], *clean, low, low + 10, high_ - 1, high_), row.long - np.array((62, 52, 40, 27, 14, 5, 0))))
    straight = row.grip + row.way * s[:, None]
    flat = np.vstack((loop, straight))
    before = (loop - row.grip) @ row.way
    reach = np.concatenate((before, s))
    high = row.high(reach)
    path = np.column_stack((row.place(flat), high))
    share = np.clip(np.concatenate((np.zeros(len(loop) - 3), (.12, .3, .62), np.clip(.8 + s / 60, 0, 1))), 0, 1)
    wide = 2 * WIRE + (WIDE - 2 * WIRE) * share
    thick = 2 * WIRE + (THICK - 2 * WIRE) * share
    point = np.clip((row.long - reach) / 60, 0, 1) ** .9
    point[:len(loop)] = 1
    wide, thick = np.maximum(wide * point, .03), np.maximum(thick * (.35 + .65 * point), .03)
    swing = np.clip((reach - twist[0]) / (twist[1] - twist[0]), 0, 1)
    turn = np.pi * one.get("turns", 3) * swing * -1
    along = np.where(reach > twist[0] + 4, there(reach, *clean), there(reach, *grip))
    # The strip leaves out what the meat hides, so the blade follows close on the shaft.
    along = np.where(reach > clean[1], np.minimum(reach, low + 10), along)
    along = np.where(reach >= high_, reach - high_ + low + 20, along)
    return bar(path, turn, wide, thick, STRIP * (number + .5), along * 1.5 + 3)


def steel(rows, looks):
    """The steel of every skewer, straightened, one above the other. What the meat covers is left out."""
    whole = np.full((SIZE // 2, SIZE, 3), 80, np.float32)
    for n, row in enumerate(rows):
        x = (np.arange(SIZE) - 3) / 1.5
        low, high = row.at(row.one["hidden"])
        x = np.where(x > low + 20, x - low - 20 + high, x).clip(0, row.long - 3)
        y = ((np.arange(STRIP) + .5 - STRIP / 2) / 1.5).clip(-REACH + 1.5, REACH - 1.5)
        spots = row.grip + row.way * x[None, :, None] + np.array((-row.way[1], row.way[0])) * y[:, None, None]
        for picture, (cx, cy, half) in looks:
            there_ = (spots - (cx, cy)) * SIZE / 2 / half + SIZE / 2
            read = cv2.remap(picture, *there_.astype(np.float32).transpose(2, 0, 1), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
            good = (np.abs(there_ - SIZE / 2) < SIZE / 2 - 1).all(-1)
            whole[n * STRIP:(n + 1) * STRIP][good] = read[good]
        # A handle lay in brighter light than its shaft. It is the same iron.
        (a, b), (c, d) = row.at(row.one["handle"]) * 1.5 + 3, row.at(row.one["shaft"]) * 1.5 + 3
        band = whole[n * STRIP:(n + 1) * STRIP]
        end = int(row.at(row.one["twist"][1]) * 1.5)
        band[:, :end] *= min(1, np.median(band[12:28, int(c):int(d)]) / np.median(band[12:28, int(a):int(b)]))
    return whole.clip(0, 255)


def lumps(rows, marks, near):
    """The outline of each chunk. Where a neighbour lies over it, it is taken to be as wide there as elsewhere."""
    seen = {name: grown(mask, 3) for name, mask in marks.items()}
    y, x = np.mgrid[:SIZE, :SIZE]
    places = near.place(np.stack((x, y), -1))
    found, covering = [], np.zeros((SIZE, SIZE), bool)
    # From the top one down, so each knows what lies on it.
    for row in sorted(rows, key=lambda r: -r.one["layer"]):
        along, aside = row.across(places)
        fresh = np.zeros_like(covering)
        for number, name in enumerate(row.one["lumps"]):
            if name in seen:
                mask = seen[name].copy()
                span = np.percentile(along[mask], (3, 97))
                box = (np.abs(along - span.mean()) < np.ptp(span) / 2) & (np.abs(aside) < 1.08)
                mask |= box & grown(covering, 3)
                shown = seen[name] & ~grown(covering, 4)
            else:
                # Nothing of it shows: it is taken to be like the one that lies on it.
                like, start = name.split("+")
                mask = seen[like]
                way = row.at(float(start)) * row.cm
                by = near.spot(row.place(row.grip) + row.way * (1, -1) * way) - np.argwhere(mask).mean(0)[::-1]
                mask = cv2.warpAffine(mask.astype(np.uint8), np.float32(((1, 0, by[0]), (0, 1, by[1]))), (SIZE, SIZE)) > 0
                shown = np.zeros_like(mask)
            mask = skin.smooth(mask.astype(float), 3) > .5
            kind = "lamb fat" if number in (1, len(row.one["lumps"]) - 2) else "lamb"
            found.append((row, number, mask, shown, kind))
            fresh |= mask
        covering |= fresh
    return found


def skewers(dish, plan, photo, high, marks, frame, closer):
    """The tray, the bread, and the skewers in the order they were laid."""
    over, radius = plan["over"], plan["radius"]
    rows = [Row(one, plan) for one in over["skewers"]]
    near = Near(plan, over["near"]["meat"]["circle"])
    meat, tall, outlines = closer["meat"]
    flat = np.zeros((SIZE, SIZE))
    # What lies on the bread and the tray, on the whole photograph.
    laid = np.zeros((SIZE, SIZE), np.uint8)
    for row in rows:
        ends = onto(plan, (row.grip - row.way * 30, row.tip))
        # With the shadow that falls below it.
        cv2.line(laid, *[tuple(int(v) for v in e.round() + (0, 5)) for e in ends], 1, 34)
    onto_ = cv2.getAffineTransform(np.float32(((0, 0), (SIZE, 0), (0, SIZE))),
                                   frame.spot(near.place(((0, 0), (SIZE, 0), (0, SIZE)))).astype(np.float32))
    every = np.any(list(outlines.values()), axis=0).astype(np.uint8)
    laid = (laid | cv2.warpAffine(cv2.dilate(every, np.ones((31, 31))), onto_, (SIZE, SIZE))) > 0
    bread = marks["bread"]
    # Little of the rim shows between the skewers, so all of it there is taken from further round.
    y, x = np.mgrid[:SIZE, :SIZE] - SIZE / 2
    turn = np.rad2deg(np.arctan2(y, x))
    laid |= ~grown(bread, 4) & np.any([(turn > a) & (turn < b) for a, b in over["crossed"]], axis=0)
    clean = ringed(photo, laid, frame, radius, shifts=(90, 270, 120, 240, 60, 300, 180, 150, 210))
    # The bread: a puffed rim round a stamped middle.
    inside, outside = thrown(over["inside"], radius, over.get("wall", .16), over.get("foot", .74), stand=.05)
    floor = np.interp(frame.far(), *np.array(inside, float).T)
    colour = np.where(bread[..., None], skin.unlit(clean, bread, .35, .3), clean)
    shown = bread & ~laid
    fine = raised(high, shown, .8, frame) * skin.smooth(shown.astype(float), 3)
    broad = raised(high, shown, 3., frame) * skin.smooth(shown.astype(float), 6)
    deep = far_in(bread, frame)
    puff = np.exp(-((deep - 1.15) / .75) ** 2)
    top = floor + over["bread"] + skin.smooth(puff, 5) * over["puff"] + skin.smooth(broad, 4) * .16 + skin.smooth(fine, 1.5) * .07
    copper = np.where(laid | bread, 0, raised(skin.level(photo.astype(float)), ~bread & (frame.far() < radius), .25, frame))
    rough = np.where(bread, .52, .27 - .05 * copper)
    maps = pictures(colour, np.where(bread, fine * 2.5, copper * 1.6), skin.smooth(rough, 1), .9)
    dish.vessel(inside, outside, frame, maps, skin.tile(clean, radius / frame.cm * .965), rough=.3)
    for side in slab(bread, top, floor + .03, frame, gap=.31, reach=.9, rim_in=.1):
        dish.add("food_bread", "Pictured bread", side, maps)
    # The meat, one chunk after the other, each in its own skin.
    found = lumps(rows, outlines, near)
    lit = (skin.unlit(meat, grown(every, 3), .5, .4) * over.get("light", 1.25)).clip(0, 255)
    fine = raised(tall, grown(every, 3), .5, near) * grown(every, 3)
    colour, relief, ways = sheets(lit, fine, [one[2:] for one in found], near.cm, AROUND)
    gloss = raised(skin.level(colour), colour.any(-1), .3, near).clip(-1, 1)
    look = pictures(colour, relief * 3, .32 - .12 * gloss, 1.)
    for (row, number, mask, _, kind), sheet in zip(found, ways):
        s = row.across(near.place(np.argwhere(mask).mean(0)[::-1]))[0] / row.cm
        middle, half = float(row.high(s)), over["half"] * (1 + .07 * np.sin(7.3 * number + row.one["layer"] * 2 + s))
        bumps = (raised(tall, mask, 1.1, near) * .24 + skin.smooth(fine, 1.3) * .07) * mask
        dish.add("food_lamb", f"Pictured {kind}", chunk(mask, middle, half, near, bumps=bumps, uneven=.09, sheet=sheet), look)
    # The steel
    strip = steel(rows, [(closer[name][0], over["near"][name]["circle"]) for name in ("left", "right")])
    square = np.zeros((SIZE, SIZE, 3))
    square[:SIZE // 2] = strip
    scratches = raised(skin.level(square), flat == 0, .12, near)
    maps = pictures(square, scratches * .8, flat + .42, .7)
    for number, row in enumerate(rows):
        dish.add("food_skewers", "Glazed steel", skewer(row, number), maps, rough=1.)
