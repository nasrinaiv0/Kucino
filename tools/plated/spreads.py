"""Dishes set from the parts in over.py: each function lays one kind of dish, from the table up.

Heights a photograph from above cannot show are chosen to fit the side views of the same dish
(pictures 3 and 5 of its set) and kept in `over` in dishes.json, in centimetres.
"""
import cv2
import numpy as np

import near
import skin
import solid
from marks import grown, onto
from over import (Frame, Setting, brushed, copied, far_in, folded, part, patched, pictures, raised, ringed, slab, thrown,
                  under)
from rolls import buns
from skewers import chunk, skewers

SIZE = skin.SIZE


def even(field, frame, reach):
    return skin.smooth(np.asarray(field, float), reach / frame.cm)


def floor_of(inside, frame):
    """How high the vessel is at each spot. Past its rim the height of the rim goes on."""
    return np.interp(frame.far(), *np.array(inside, float).T)


def closed(mask):
    """An area without its holes."""
    line, _ = cv2.findContours(cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((13, 13))),
                               cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [max(line, key=len)], 1) > 0


def across(at, line, frame):
    """Places as distances along and across the line between two points of the crop, in centimetres."""
    a, b = frame.place(line)
    along = (b - a) / np.linalg.norm(b - a)
    away = np.asarray(at, float) - (a + b) / 2
    return away @ along, away @ np.array((-along[1], along[0]))


def parcel(dish, plan, photo, high, marks, frame):
    """A whole fish on a stiff banana leaf that bridges a plate and hangs past its rim."""
    over, radius = plan["over"], plan["radius"]
    fish, leaf = marks["fish"], marks["leaf"] | marks["fish"]
    twine = marks["twine"] & ~leaf
    inside, outside = thrown(over["inside"], radius, over.get("wall", .45), over.get("foot", .6))
    floor = floor_of(inside, frame)
    # The plate
    clean = ringed(photo, grown(leaf, 9) | grown(twine, 13), frame, radius)
    flat = np.zeros((SIZE, SIZE))
    dish.vessel(inside, outside, frame, pictures(clean, flat, np.full_like(flat, .3), .4),
                skin.tile(clean, radius / frame.cm * .93, over["outside"][::-1]))
    # The leaf is stiff: it lies on the floor in the middle, on the rim outside, and in the air between.
    crown = floor + .14 * (frame.far() > inside[-1][0] * .9)
    rest = even(floor, frame, 1.6)
    rest = even(np.maximum(rest, crown), frame, .3) + .16
    colour = skin.unlit(photo, leaf, .3, .8)
    alone = leaf & ~grown(fish, 6)
    ribs = np.where(alone, raised(high, alone, 1.4, frame), 0) * even(alone, frame, .15)
    sheet = rest + .12 + even(ribs, frame, .06) * over.get("ribs", .2)
    # Under the fish it is steeped in sauce and shade.
    green = under(colour, grown(fish, 4), leaf) * (1 - .6 * even(grown(fish, 3), frame, .12))[..., None]
    wet = np.full((SIZE, SIZE), .3) - .1 * raised(skin.level(photo.astype(float)), leaf, .4, frame).clip(-1, 1)
    maps = pictures(green, ribs * 2.5, wet, .8)
    for side in slab(leaf, sheet + .07, sheet - .07, frame, gap=.21, reach=.07, rim_in=.04, sheet=True):
        dish.add("food_leaf", "Pictured leaf", side, maps)
    # The fish: a full body, and fins that lie flat on the leaf.
    body = grown(grown(fish, -int(over["fins"] / frame.cm)), int(over["fins"] / frame.cm)) & fish
    deep = far_in(body, frame)
    share = np.clip(deep / over["round"], 0, 1)
    full = even((1 - (1 - share) ** 2.3) ** .75, frame, .22)
    fine = raised(high, fish, .9, frame) * even(grown(fish, -4), frame, .1)
    top = sheet + .2 + over["thick"] * full + even(fine, frame, .04) * .16
    low = sheet + .02 + .8 * full * (1 - np.clip(deep / 1.6, 0, 1)) ** 2
    reach = .12 + .8 * even(np.clip(full * 1.6, 0, 1), frame, .3)
    skinny = np.full((SIZE, SIZE), .3) - .1 * raised(skin.level(photo.astype(float)), fish, .3, frame).clip(-1, 1)
    maps = pictures(skin.unlit(photo, fish, .3, .5), fine * 3, skinny, .9)
    for side in slab(fish, top, low, frame, gap=.13, reach=reach):
        dish.add("food_fish", "Pictured fish", side, maps)
    for side in slab(twine, floor + .3, floor + .02, frame, gap=.12, reach=.15):
        dish.add("food_twine", "Pictured twine", side, pictures(photo.astype(float), flat, flat + .8))


def rolled(dish, plan, photo, high, marks, frame):
    """A crisp pancake rolled to a wide tube, open at both ends and torn over its filling, on a leaf in
    a tray with small bowls."""
    over, radius = plan["over"], plan["radius"]
    whole = closed(marks["shell"] | marks["lace"] | marks["filling"])
    lace = whole & marks["lace"] & ~marks["shell"]
    filling = grown(closed(marks["filling"]), 4) & whole & ~marks["shell"] & ~lace
    inside, outside = thrown(over["inside"], radius, over.get("wall", .22), over.get("foot", .88), stand=.05)
    floor = floor_of(inside, frame)
    bowls = [frame.around(frame.place(onto(plan, one["at"]))) for one in over["bowls"]]
    sizes = [one["r"] * SIZE / 2 / (plan["circle"][2] * over["spare"]) * frame.cm for one in over["bowls"]]
    cups = np.any([a.far() < r * 1.02 for a, r in zip(bowls, sizes)], axis=0)
    leaf = marks["leaf"]
    # The tray, the leaf cut to fit it, and the bowls
    flat = np.zeros((SIZE, SIZE))
    clean = ringed(photo, grown(whole | leaf | cups, 7), frame, radius)
    shown = leaf & ~grown(whole | cups, 8)
    colour = skin.unlit(photo, shown, .3, .5)
    green = under(colour, grown(whole | cups, 8), leaf)
    rib = np.diff(onto(plan, over["rib"]), axis=0)[0]
    green = copied(green, grown(whole | cups, 8), leaf, rib / np.linalg.norm(rib),
                   [side * step for step in range(40, 560, 40) for side in (1, -1)])
    ribs = raised(high, shown, 1.2, frame) * even(shown, frame, .15)
    sheet = floor + .2 + even(ribs, frame, .08) * .06
    maps = pictures(green, ribs * 2, flat + .28, .9)
    for side in slab(leaf, sheet + .05, sheet - .05, frame, gap=.42, reach=.05, rim_in=.03, sheet=True):
        dish.add("food_leaf", "Pictured leaf", side, maps)
    # The leaf hides most of the tray, so the tray's pictures have room there for the bowls and the filling.
    kept = [onto(plan, one.get("kept", one["at"])) - onto(plan, one["at"]) for one in over["bowls"]]
    seen = skin.unlit(photo, whole, .3, .5)
    chutney = np.any([a.far() < r * .84 for a, r in zip(bowls, sizes)], axis=0)
    heap = grown(filling, 22) & whole
    lumps = raised(high, filling, 1.3, frame) * even(filling, frame, .1)
    drops = raised(high, chutney, .8, frame) * even(chutney, frame, .12)
    dressed = np.where(chutney[..., None], skin.unlit(photo, chutney, .3, .6), photo)
    mixed, wet, relief = clean.astype(float), flat + .29, lumps * heap
    for here, r, by in zip(bowls, sizes, kept):
        by = np.float32(((1, 0, by[0]), (0, 1, by[1])))
        lay = [cv2.warpAffine(field.astype(float), by, (SIZE, SIZE)) for field in (here.far() < r, dressed, chutney, drops)]
        on = lay[0] > .5
        mixed[on], wet[on], relief[on] = lay[1][on], .29 - .07 * lay[2][on], lay[3][on]
    mixed = np.where(heap[..., None], under(seen, heap & ~filling, whole & filling), mixed)
    wet = np.where(heap, .26, wet) - .05 * relief.clip(-1, 1)
    shared = pictures(mixed, relief * 3, wet, .9 * even(relief != 0, frame, .05))
    dish.vessel(inside, outside, frame, shared, brushed(over["outside"]), rough=.26)
    for here, r, one, by in zip(bowls, sizes, over["bowls"], kept):
        cup(dish, one, drops, here, r, sheet, shared, by)
    # The tube
    line = onto(plan, over["axis"])
    y, x = np.mgrid[:SIZE, :SIZE]
    along, aside = across(frame.place(np.stack((x, y), -1)), line, frame)
    wide, mid = widths(whole, along, aside, frame)
    turn = (aside - mid) / wide
    thin = over.get("thin", .16)
    # It lies on the rim at both ends and sags on the leaf between them.
    rail = np.array([(s, (floor + .3)[whole & (np.abs(along - s) < .3)].max()) for s in np.arange(-26, 26, .5)
                     if (whole & (np.abs(along - s) < .3)).any()])
    ends = np.interp(along, rail[:, 0], rail[:, 1])
    lift = even(ends, frame, 2.2)
    lift += max(0, (floor + .3 - lift)[whole & (np.abs(turn) < .7)].max()) * .8
    low, tall = over["low"], over["tall"]
    axle = lift + low
    outer = np.sqrt(np.clip(1 - turn ** 2, 0, 1))
    inner = np.sqrt(np.clip(1 - (turn * wide / (wide - thin)) ** 2, 0, 1))
    shell = whole & ~grown(lace | filling, 1)
    wave = even(raised(high, shell, 1.6, frame), frame, .12) * np.clip(outer * 1.5 - .3, 0, 1) * over.get("wave", .12)
    flap = axle + tall * outer + wave
    lining = np.minimum(axle + (tall - thin) * inner + wave, flap - thin * .7 * outer)
    bottom = axle - low * np.minimum(outer * 1.14, 1)
    trough = np.maximum(axle - (low - thin) * np.minimum(inner * 1.14, 1), bottom + thin * .7 * outer)

    def read(places, spots):
        # The photograph sees the sides of the tube squeezed, so they borrow from nearer its crown.
        t = solid.read(turn, spots)
        w = solid.read(wide, spots)
        far = folded((1 - np.abs(t)) * w, .34 * wide.mean(), 1, .07) - (1 - np.abs(t)) * w
        a, b = frame.place(line)
        way = np.array((-(b - a)[1], (b - a)[0])) / np.linalg.norm(b - a)
        return frame.spot(places - (np.sign(t) * far)[:, None] * way)
    fine = raised(high, whole, .5, frame)
    brown = under(seen, grown(lace | filling, 5) & whole, whole, 13)
    crust = pictures(brown, fine * 1.5, flat + .38 - .08 * fine.clip(-1, 1), 1.)
    # Inside it is pale and full of holes, as its two open ends show. Along its sides it is the crust that shows.
    pale = patched(seen, lace)
    side = even(shell & (np.abs(turn) > .93), frame, .06)[..., None]
    pale = pictures(pale * (1 - side) + brown * side, fine * 1.5, flat + .55, 1.)
    # At its sides the upper half runs into the lower one without an edge.
    lip = np.where(grown(shell, 3) & (np.abs(turn) > .93), .008, .08)
    steps = (.012, .05, .12, .23, .38, .58, .85)
    for mask, over_, below, looks in ((shell, flap, lining, (crust, pale)), (whole, trough, bottom, (pale, crust))):
        sides = slab(mask, over_, below, frame, gap=.25, reach=lip, steps=steps, read=read, sheet=True)
        for side, maps, look in zip(sides, looks, ("", " inside") if mask is shell else (" inside", "")):
            dish.add("food_roll", f"Pictured crust{look}", side, maps)
    heap &= np.abs(turn) < .86
    top = np.where(filling, axle + tall * .8 * outer + even(lumps, frame, .05) * .6, lining - .25)
    top = np.minimum(even(top, frame, .06), np.where(grown(filling, -8), 99, lining - .1))
    for side in slab(heap, top, np.minimum(trough + .05, top - .3), frame, gap=.17, reach=.3):
        dish.add("food_filling", "Pictured filling", side, shared)


def widths(mask, along, aside, frame, step=.5):
    """The half width and the middle of a long piece at each distance along it. Its cut ends do not count."""
    rows = []
    for s in np.arange(along[mask].min(), along[mask].max(), step):
        t = aside[mask & (np.abs(along - s) < step / 2)]
        if len(t):
            rows.append((s, (t.max() - t.min()) / 2, (t.max() + t.min()) / 2))
    s, half, mid = np.array(rows).T
    good = half > np.percentile(half, 80) * .965
    fit = [np.polyval(np.polyfit(s[good], v[good], 3), np.clip(along, s[good].min(), s[good].max())) for v in (half, mid)]
    return fit[0], fit[1]


def cup(dish, one, drops, here, r, ground, maps, kept):
    """A small bowl of chutney on the tray. Its picture is `kept` that far from where it stands."""
    tall, wall = one.get("tall", 3.), .16
    inside, outside = thrown(((0, .3), (.5, .32), (.7, .55), (.82, 1.1), (.89, tall * .75), (.955, tall)), r, wall, .55,
                             stand=.12, bead=.08)
    middle = here.spot((0, 0))
    base = solid.read(ground, middle[None])[0] + .03
    by = np.append(here.middle, base)
    there = here.around(here.middle + (kept[0] * here.cm, -kept[1] * here.cm))
    dish.vessel(inside, outside, there, maps, brushed(one["tone"]), turns=56, rough=.24, by=by, look="Glazed bowl")
    level = tall * one.get("full", .72)
    bed = level + even(drops, here, .05) * one.get("rough", .14)
    points, faces = solid.bed(bed, here, r * .87, one.get("triangles", 4200), step=1.4)
    side = solid.surface(points, faces, there.spot(points[:, :2]))
    side.pos = side.pos + by
    dish.add("food_chutney", "Pictured soup of the bowls", side, maps)


def wells(dish, plan, photo, high, marks, frame, closer=None):
    """A pressed steel tray: wells with raised walls between them, and what lies in each."""
    over, radius = plan["over"], plan["radius"]
    foods = [(name, mark) for name, mark in marks.items() if name in over["foods"]]
    ground = np.interp(frame.far() / radius, *np.array(over["inside"], float).T)
    for name in over["wells"]:
        # Every wall is rounded over at the top and runs out into the floor.
        well = marks[name] | grown(marks.get(over["wells"][name], marks[name]), 12)
        well = even(well, frame, .3) > .5
        share = np.clip(far_in(well, frame) / over["slope"], 0, 1)
        ground -= over["deep"] * share ** 2 * (3 - 2 * share)
    ground = even(ground, frame, .08)
    covered = np.any([mark for _, mark in foods], axis=0)
    flat = np.zeros((SIZE, SIZE))
    # One picture serves the steel and all that lies on it, since everything keeps its place in it.
    lines = np.where(covered, 0, raised(skin.level(photo.astype(float)), ~covered & (frame.far() < radius), .3, frame))
    colour, bumps, shine = photo.astype(float), lines * .4, flat + over.get("shine", .26)
    rises = {}
    for name, mask in foods:
        how = over["foods"][name]
        fine = raised(high, mask, how.get("grain", .7), frame)
        rises[name] = even(fine * even(grown(mask, -2), frame, .06), frame, .04) * how.get("rough", .1)
        soft = skin.smooth(mask.astype(float), 1.2)
        light = raised(skin.level(photo.astype(float)), mask, .3, frame).clip(-1, 1)
        colour += (skin.unlit(photo, mask, .3, .5) - colour) * soft[..., None]
        bumps += (fine * 2.5 - bumps) * soft
        shine += (how.get("shine", .3) - .08 * light - shine) * soft
    maps = pictures(colour, bumps, shine, .8)
    join_ = over["join"]
    top, z = np.array(over["inside"], float)[-1]
    inside, outside = thrown(((0, .3), (join_ - .012, .9), (join_, np.interp(join_, *np.array(over["inside"]).T)),
                              ((join_ + top) / 2, np.interp((join_ + top) / 2, *np.array(over["inside"]).T)), (top, z)),
                             radius, over.get("wall", .12), over.get("foot", .8), stand=.05)
    dish.vessel(inside, outside, frame, maps, brushed(over["outside"]), rough=.28)
    points, faces = solid.bed(ground, frame, radius * (join_ + .002), 24000)
    dish.add("vessel", "Glazed inside", solid.surface(points, faces, frame.spot(points[:, :2])), maps, .5, .7)
    for name, mask in foods:
        how = over["foods"][name]
        look = f"Pictured {how.get('look', name)}"
        if how.get("level"):
            # What is spooned in finds its level, and its edge is where that meets the wall.
            edge = mask & ~grown(mask, -3)
            level = np.median(ground[edge]) + .04
            bed = np.where(mask, level + rises[name], level - .1)
            points, faces = solid.bed(even(bed, frame, .03), frame, radius * join_, how["triangles"], step=1.5)
            near_ = solid.read(grown(mask, 14).astype(float), frame.spot(points[:, :2])) > .5
            faces = faces[near_[faces].all(1)]
            dish.add(f"food_{name}", look, slim(solid.surface(points, faces, frame.spot(points[:, :2]))), maps)
            ground = np.where(mask, np.maximum(ground, level + rises[name]), ground)
            continue
        if how.get("block"):
            # A cut piece with upright sides, such as butter: they wear its top folded down.
            floor = np.median(ground[mask])
            dish.add(f"food_{name}", look, chunk(mask, floor + how["thick"] / 2, how["thick"] / 2 + .04, frame, gap=.17,
                                                 edge=how["reach"], crown=.07, bumps=rises[name] * 3, fold=how["block"]), maps)
            ground = np.where(mask, np.maximum(ground, floor + how["thick"]), ground)
            continue
        deep = far_in(mask, frame)
        full = (1 - (1 - np.clip(deep / how.get("round", 2), 0, 1)) ** 2) ** .8
        rest = even(ground, frame, how.get("bridge", .3))
        crown = rest + how["thick"] * (1 - how.get("dome", 0) * (1 - even(full, frame, .1))) + rises[name]
        for side in slab(mask, crown, np.minimum(ground - .05, crown - .1), frame, gap=how.get("gap", .16),
                         reach=how.get("reach", .2)):
            dish.add(f"food_{name}", look, side, maps)
        ground = np.where(mask, np.maximum(ground, crown), ground)
    if closer:
        buns(dish, plan, closer)


def slim(surface):
    """Without the corners no face uses."""
    return part(surface.pos, surface.norm, surface.uv * SIZE, surface.indices)


KINDS = {"parcel": parcel, "rolled": rolled, "wells": wells, "skewers": skewers}


def lay(name, plan, seen, maps=False):
    """All parts of the dish, as (node, material's name, surface, material)."""
    photo = cv2.imread(str(seen / "crop.png"))
    high = cv2.imread(str(seen / "height.png"), cv2.IMREAD_UNCHANGED) / 65535.
    dish = Setting()
    more = {"closer": near.looked(seen, plan)} if "near" in plan["over"] else {}
    KINDS[plan["over"]["kind"]](dish, plan, photo, high, dict(np.load(seen / "marks.npz")),
                                Frame(plan["radius"], plan["over"]["spare"]), **more)
    return dish.parts
