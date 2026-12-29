"""Dishes whose food is laid out piece by piece, each a solid of its own, instead of raised as one bed.

`set` in dishes.json names how they are made. What was read by eye off the photograph, such as the
line of a rim or where two pieces meet, is in marks.json, in the photograph's own places.
"""
import json
from pathlib import Path

import cv2
import numpy as np

from model import Material, Surface, unit
import balls
import boat
import buns
import oval
import skin
import slices
import solid
import steamers
import vessel

SIZE = solid.SIZE
MARKS = json.loads((Path(__file__).parent / "marks.json").read_text())


def sewn(points, faces, spots, tone=None):
    """A surface whose normals run on over corners that lie in one place but wear different ones."""
    same = np.unique(points.round(5), axis=0, return_inverse=True)[1].ravel()
    a, b, c = points[faces].transpose(1, 0, 2)
    weight = np.cross(b - a, c - a)
    keep = np.linalg.norm(weight, axis=1) > 1e-9
    total = np.zeros((same.max() + 1, 3))
    for column in faces.T:
        np.add.at(total, same[column], weight)
    facing = unit(total)[same]
    facing[np.linalg.norm(facing, axis=1) < .5] = (0, 0, 1)
    white = np.full((len(points), 3), 255.) if tone is None else tone
    return Surface(points, facing, white, spots / SIZE, faces[keep])


def gleam(rough):
    return cv2.resize(skin.shine(rough), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)


def rich(picture, by):
    """The same picture with deeper colour and the same light."""
    lab = cv2.cvtColor((picture / 255).astype(np.float32), cv2.COLOR_BGR2LAB)
    lab[..., 1:] *= by
    return (cv2.cvtColor(lab, cv2.COLOR_LAB2BGR) * 255.).clip(0, 255)


def wiped(photo, gone, away, half):
    """The plate with what lay on it, and the shadow of that, taken away: at each distance from its rim
    it has the tone that is seen there beside the food, with the fine grain of the glaze over it."""
    seen = photo.astype(float)
    ring = np.clip(away, 0, half).astype(int)
    known = (away < half) & ~gone
    rows, tones = [], []
    for r in range(0, int(half) + 1, 4):
        here = known & (np.abs(ring - r) < 6)
        # Where food covers most of a ring, the little that shows is stained or in its shade.
        if here.sum() > max(60, .35 * ((away < half) & (np.abs(ring - r) < 6)).sum()):
            rows.append(r)
            tones.append(np.percentile(seen[here], 60, axis=0))
    if not rows:
        return seen
    tone = np.stack([np.interp(ring, rows, np.array(tones)[:, i]) for i in range(3)], -1)
    tone = np.stack([skin.smooth(tone[..., i], 5) for i in range(3)], -1)
    speck = skin.smooth(np.random.default_rng(5).normal(0, 1.6, ring.shape), .8)[..., None] * 1.5
    # The rim itself stays as it was photographed.
    share = np.clip((half * .93 - away) / 12, 0, 1)[..., None]
    share = np.maximum(share, gone[..., None])
    return (seen * (1 - share) + (tone + speck) * share).clip(0, 255)


def unshaded(bare, within):
    """A white plate without the shadows that fell on it. What ran out on it has a colour of its own and stays."""
    span = np.ptp(bare, axis=2)
    white = within & (span < 30) & (skin.level(bare) > .7)
    tone = np.median(bare[white], axis=0)
    share = skin.smooth(within * np.clip(1 - (span - np.ptp(tone) - 14) / 26, 0, 1), 1.2)[..., None] * .85
    return bare * (1 - share) + tone * share


def thrown(photo, bare, rim, plan, parts):
    """The vessel, turned along its rim. `bare` is the photograph with the food taken off."""
    inside, outside, level = vessel.section(plan["vessel"], rim.radius, plan["food"], plan.get("lip"))
    kind = vessel.KINDS[plan["vessel"]]
    bumps = skin.grain(np.zeros((SIZE, SIZE)), bare, fine=.35)
    turned = rim.turn(solid.rounded(np.vstack((outside[:1], inside[::-1]))), 0, lambda at: rim.frame.spot(at[..., :2]))
    parts.append(("vessel", "Glazed inside", turned,
                  Material(1., (skin.crisp(bare)[..., ::-1], bumps, gleam(np.full((SIZE, SIZE), kind.rough))), .5, 1., .7)))
    tone = plan.get("outside")
    glaze = skin.tile(rim.straightened(photo), SIZE / 2 / solid.SPARE * plan.get("glaze", .955), tone and tone[::-1])
    turned = rim.turn(solid.rounded(outside[::-1]), 0, rim.wound)
    parts.append(("vessel", "Glazed outside", turned, Material(kind.rough, (glaze[..., ::-1], None, None), 1., 1., .7)))
    return rim.floor(inside)


def sliced(photo, plan, marks, frame, place, parts):
    rim = oval.Rim(marks["rim"], plan["circle"], frame)
    colour = skin.unlit(photo, cv2.dilate((rim.away < rim.half * .8).astype(np.uint8), np.ones((3, 3))) > 0)
    section = vessel.section(plan["vessel"], rim.radius, plan["food"], plan.get("lip"))[0]
    found, covered, crust = slices.lay(marks, plan, colour, rim.floor(section), frame, place)
    hole = cv2.dilate(covered.astype(np.uint8), np.ones((9, 9))) > 0
    bare = skin.fill(photo, hole, rim.away < rim.half - 4, 9).astype(float)
    # Under the meat, and a hair beyond it, the plate is dark and brown with juice.
    below = skin.smooth(hole.astype(float), 4)[..., None]
    bare = unshaded(bare, rim.away < rim.half * .97) * (1 - below * (.62, .52, .42))
    thrown(photo, bare, rim, plan, parts)
    # The crust is lacquered, and so is the meat where the glaze ran over it. The rest of a slice is moist.
    ran = np.clip((np.ptp(colour, axis=2) - 85) / 50, 0, 1)
    shiny = skin.smooth(np.maximum(crust, ran), 1.5)
    bumps = skin.grain(np.zeros((SIZE, SIZE)), colour, fine=1.1)
    look = Material(1., (skin.crisp(rich(colour, 1.14))[..., ::-1], bumps, gleam(.32 - .2 * shiny)), 1., 1., .8)
    for points, faces, spots in found:
        parts.append(("food_pork", "Pictured pork", sewn(points, faces, spots), look))


def boated(photo, plan, marks, frame, place, parts):
    hull = boat.Boat(marks["boat"], frame, place)
    ground = hull.ground(frame)
    round_ = []
    for x, y, r in marks["balls"]:
        middle = frame.place(place((x, y)))
        reach = np.linalg.norm(frame.place(place((x + r, y))) - middle)
        round_.append(balls.Ball(*middle, reach, solid.read(ground, frame.spot(middle[None]))[0]))
    flakes, ropes, under = balls.covered(marks, frame, place, round_)
    within = cv2.erode(hull.inside(frame).astype(np.uint8), np.ones((9, 9))) > 0
    green, dark = (mask & within for mask in balls.kinds(photo.astype(float))[2:])
    # The boat as it is without its food. What ran out beside the balls also lies under them.
    hole = cv2.dilate((under | flakes | ropes).astype(np.uint8), np.ones((9, 9))) > 0
    bare = skin.fill(boat.only(photo, marks["boat"], place), hole, np.ones_like(hole), 7).astype(float)
    pool = np.median(photo[dark & ~hole].astype(float), axis=0)
    share = skin.smooth(np.clip((cv2.distanceTransform(under.astype(np.uint8), cv2.DIST_L2, 5) - 6) / 24, 0, 1), 4)[..., None]
    bare = bare * (1 - share) + pool * share
    wet = skin.smooth(np.maximum(dark & ~hole, share[..., 0] > .5).astype(float), 1.5)
    wood = boat.grain(boat.only(photo, marks["boat"], place), frame, hull)
    inside, outside = boat.build(hull, frame)
    pale = lambda picture: rich((picture * 1.07).clip(0, 252), .84)     # shade turns thin wood yellow, daylight does not
    flat = np.zeros((SIZE, SIZE))
    look = Material(1., (skin.crisp(pale(bare))[..., ::-1], skin.grain(flat, bare, fine=.4), gleam(.6 - .46 * wet)), .8, 1., .8)
    parts += [("vessel", "Thin wood", one, look) for one in inside]
    parts += [("vessel", "Thin wood outside", one, Material(.62, (pale(wood)[..., ::-1], None, None), 1., 1., .8)) for one in outside]
    close = cv2.resize(plan["close"], None, fx=.27, fy=.27, interpolation=cv2.INTER_AREA)
    seen = np.zeros(close.shape[:2], np.uint8)
    cv2.fillPoly(seen, [(np.array(ring) * .27).round().astype(np.int32) for ring in marks["skin"]], 1)
    for half, (sheet, shine) in enumerate(balls.skins(photo, close, seen > 0, round_, frame, flakes, ropes)):
        look = Material(1., (skin.crisp((sheet * (1.02, 1.1, 1.16)).clip(0, 252))[..., ::-1], skin.grain(flat, sheet, fine=.9), gleam(.46 - .32 * shine)), 1., 1., .8)
        for n, ball in enumerate(round_[half * 4:half * 4 + 4]):
            tile = (n % 2 * balls.TILE, n // 2 * balls.TILE)
            parts.append(("food_balls", f"Pictured ball {half + 1}", balls.shape(ball, shine, tile, n + half * 4 + 1), look))
    pick = np.random.default_rng(7)
    colour = skin.crisp(photo.astype(float))[..., ::-1]
    look = Material(.3, ((colour * (1., .97, .88)).astype(np.uint8), None, None), 1., 1., .7)      # egg yolk, not cream
    ways = [balls.laid(place(line), round_, ground, frame) for line in marks["mayo"]]
    parts += [("food_mayonnaise", "Pictured mayonnaise", one, look)
              for one in balls.ropes_of(ways, frame, photo)]
    # A shaving standing up has the light behind it, which it did not in the photograph.
    look = Material(.55, ((colour * .8 + np.array((228, 178, 146)) * .38).clip(0, 250).astype(np.uint8), None, None), 1., 1., .85)
    lines = [place(line) for line in marks["flakes"]]
    for line in lines:
        parts.append(("food_bonito", "Bonito leaves", balls.flake(line, round_, ground, frame, pick), look))
    # The picture on the table shows a heap that stands up; from above its upright flakes are only edges.
    for _ in range(26):
        line = lines[pick.integers(len(lines))]
        angle = pick.uniform(0, 6.28)
        turn = np.array(((np.cos(angle), -np.sin(angle)), (np.sin(angle), np.cos(angle))))
        narrow = turn @ np.diag((pick.uniform(.7, 1), 1)) * pick.uniform(.9, 1.35)
        middle = np.array((pick.normal(0, .75), pick.uniform(-4.6, 4.9))) + boat.middle(hull)
        parts.append(("food_bonito", "Bonito leaves",
                      balls.flake(line, round_, ground, frame, pick, lift=.05, move=(narrow, middle)), look))
    green = cv2.resize(rich(colour[..., ::-1], 1.25), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA)[..., ::-1]
    look = Material(.5, (green, None, None), 1., 1., .9)
    parts += [("food_laver", "Laver leaves", one, look)
              for one in balls.laver(photo, round_, ground, ways, frame, pick, within & ~flakes)]


def steamed(photo, plan, marks, frame, place, parts):
    steamers.lay(plan, marks, parts)


def filled(photo, plan, marks, frame, place, parts):
    buns.lay(plan, marks, parts)


SETS = {"slices": sliced, "boat": boated, "steamers": steamed, "buns": filled}


def lay(name, plan, seen, maps=False):
    """All parts of the dish, as (node, material's name, surface, material)."""
    parts = []
    # Beside the crop these ways read the picture from near, and some of them the whole photograph.
    photo, close = (cv2.imread(str(seen / f"{one}.png")) for one in ("crop", "close"))
    plan = plan | {"close": close, "seen": seen}
    SETS[plan["set"]](photo, plan, MARKS[name], solid.Frame(plan["radius"]),
                      lambda marks: oval.crop_spots(marks, plan["circle"]), parts)
    return parts
