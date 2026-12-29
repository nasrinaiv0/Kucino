"""Bamboo steamers with their dumplings, each steamer a vessel of its own beside the next.

Lengths are in centimetres. A steamer is measured from its own middle, with the table at 0.
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

from eye import Eye, View, circled
from model import Material
import oval
import side
import skin
import solid
import upright

SIZE = solid.SIZE
FLOOR, LEDGE, LIP = 2.9, 5.5, 6.3   # the slats, the outer hoop, and the inner hoop that holds the next steamer
CAMERA = 86                         # how high the camera was over the rim, from how far the floor seems moved in
SMALL = 760                         # a steamer is about 620 pixels wide in the photograph
TURNS = 120
PULL, TURN_IN = .1, .3
LIGHTER = 1.12                      # the sides face the light that the rim, seen from above, does not
HAR_GOW = {"tall": 3.05, "belly": .95, "crest": .75, "tips": .25}
SIU_MAI = {"tall": 3.3}


def small(picture, size=SMALL):
    return cv2.resize(picture, (size, size), interpolation=cv2.INTER_AREA)


def hoops(photo, circles, reach):
    """Bamboo as it runs round a rim, laid out flat: the calm stretch of the photographed ring of each steamer."""
    k = photo.shape[1] / 1600
    rows = []
    for x, y, r in circles:
        a = np.deg2rad(np.linspace(172, 100, 1024))
        away = np.linspace(r - 2, r - reach, 128)[:, None]
        ring = cv2.remap(photo, ((x + away * np.cos(a)) * k).astype(np.float32),
                         ((y - away * np.sin(a)) * k).astype(np.float32), cv2.INTER_CUBIC)
        ring = side.endless(side.even(ring, 60, .9, across=.8))
        # A rim is a thumb wide in the photograph and twice as high here, so its lines are softened.
        mean = ring.mean((0, 1))
        rows.append(cv2.resize(mean * LIGHTER + (ring - mean) * .8, (1024, 256), interpolation=cv2.INTER_CUBIC))
    return np.vstack(rows).clip(0, 255)


def turned(section, spots):
    return solid.lathe(solid.rounded(np.array(section, float), 2), TURNS, spots)


def bamboo(radius):
    """The rings of one steamer: (profile from below to the inside, kind of picture)."""
    r = radius
    return [
        ([(0, .12), (r - 1, .12), (r - .85, 0), (r - .3, 0)], (.6, .3)),
        ([(r - .3, 0), (r - .16, .02), (r - .08, .1), (r - .05, .3), (r - .05, 2.45), (r - .1, 2.62)], (0, 1)),
        ([(r - .1, 2.62), (r - .3, 2.68), (r - .3, 2.74), (r - .08, 2.8), (r, 2.95), (r, LEDGE - .22), (r - .05, LEDGE - .06)], (1, 0)),
        ([(r - .05, LEDGE - .06), (r - .16, LEDGE), (r - .5, LEDGE + .01), (r - .6, LEDGE - .06)], None),
        ([(r - .6, LEDGE - .06), (r - .61, LEDGE + .1), (r - .61, LIP - .14), (r - .65, LIP - .05)], (0, .3)),
        ([(r - .65, LIP - .05), (r - .74, LIP), (r - .95, LIP), (r - 1.05, LIP - .07)], None),
        ([(r - 1.05, LIP - .07), (r - 1.08, LIP - .25), (r - 1.08, FLOOR - .3)], (1.95, 1.05)),
    ]


def vessel(view, middle, radius, looks, parts):
    for section, down in bamboo(radius):
        if down is None:        # What faces the camera wears its own photograph.
            made = turned(section, lambda at: view.spots(at + (*middle, 0)))
            name, look = looks["seen"]
        else:
            def wound(at, down=down):
                walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(at[:, 0], axis=0), axis=1)))
                rows = (down[0] + (down[1] - down[0]) * walk / walk[-1]) / 2
                along = np.linspace(0, 5, at.shape[1]) + .37 * down[0]
                return np.stack(np.meshgrid(along, rows), -1) * SIZE
            made = turned(section, wound)
            name, look = looks["bamboo"]
        made.pos[:, :2] += middle
        parts.append(("vessel", name, made, look))


def kinds(colour, inside):
    """In a siu mai: the yellow wrapper, and the orange roe."""
    hsv = cv2.cvtColor(colour.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(float)
    lab = cv2.cvtColor(colour.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(float) - 128
    orange = (lab[..., 1] > 24) & (hsv[..., 1] > 150)
    yellow = (lab[..., 2] > 24) & (hsv[..., 1] > 88) & ~orange
    roe = cv2.morphologyEx((orange & inside).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9)))
    roe = cv2.morphologyEx(roe, cv2.MORPH_CLOSE, np.ones((21, 21))) > 0
    away = cv2.distanceTransform(inside.astype(np.uint8), cv2.DIST_L2, 5)
    # The filling is one round area in the middle. A yellow gleam on it does not make it wrapper.
    filling = inside & ~(skin.smooth(yellow.astype(float), 2.5) > .5) & (away > 9) | (away > away.max() * .62)
    filling = cv2.morphologyEx(filling.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(2, (25, 25)))
    count, marks, sizes, _ = cv2.connectedComponentsWithStats(filling)
    filling = marks == 1 + sizes[1:, 4].argmax() if count > 1 else filling > 0
    return skin.smooth(filling.astype(float), 3) > .5, roe


class Table:
    """Maps between a steamer's own places and its square of the photograph, at one height."""

    def __init__(self, view, middle, z):
        self.view, self.middle, self.z = view, middle, z
        self.cm = view.eye.cm * 2 * view.circle[2] * solid.SPARE / SIZE

    def spot(self, flat):
        flat = np.asarray(flat, float)
        return self.view.spots(np.concatenate((flat + self.middle, np.full((*flat.shape[:-1], 1), self.z)), -1))

    def line(self, marks, gap):
        flat = self.view.eye.place(marks, self.z) - self.middle
        round_ = np.linalg.norm(flat - np.roll(flat, 1, 0), axis=1).sum()
        return oval.closed(flat, int(round_ / gap), 6)


def seen(view, middle, points):
    return view.spots(points + (*middle, 0)) / SIZE


def har_gow(one, view, middle, colour, look, parts):
    """A shrimp dumpling: a round belly, and a thin crest that stands between two tips."""
    size = HAR_GOW
    table = Table(view, middle, FLOOR + 1.3)
    edge = table.line(one["line"], .11)
    away = upright.reaching(edge, FRAME)
    wide = away.max()
    # Along the shorter way between its two tips runs the crest, which stands higher than the belly's edge.
    tips = sorted(int(np.linalg.norm(edge - (view.eye.place(np.array(tip), table.z) - middle), axis=1).argmin())
                  for tip in one["tips"])
    n, share = len(edge), np.zeros(len(edge))
    span = np.arange(tips[0], tips[1] + 1)
    if one.get("other"):
        span = np.arange(tips[1], tips[0] + n + 1)
    share[span % n] = np.sin(np.linspace(0, np.pi, len(span))) ** .7
    near_tip = np.exp(-(np.minimum.reduce([np.minimum(abs(np.arange(n) - t), n - abs(np.arange(n) - t)) for t in tips]) * .1 / .45) ** 2)
    rim = FLOOR + size["belly"] + upright.around(size["crest"] * share + size["tips"] * near_tip, reach=3)
    # Folds catch the light and the creases between them do not.
    light = skin.level(colour)
    folds = ((skin.smooth(light, 3.) - skin.smooth(light, 13)) / .05).clip(-1.3, 1.3)
    nearest = cKDTree(edge)

    def height(flat):
        deep = solid.read(away, FRAME.spot(flat))
        far, which = nearest.query(flat, k=6)
        low = (rim[which] / (far + .05) ** 2).sum(1) / (1 / (far + .05) ** 2).sum(1)
        u = (deep / wide).clip(0, 1)
        dome = (1 - (1 - u) ** 2.3) ** (1 / 2.1)
        fold = solid.read(folds, table.spot(flat)) * .075 * np.clip(deep / .25, 0, 1)
        return low + (FLOOR + size["tall"] - low) * dome + fold

    body = upright.core(edge, FRAME, .95, .62)
    # Near its widest line a dumpling is too steep for the picture's even grid, so the wall begins further in.
    begin = edge + (body - edge) * TURN_IN
    points, faces = upright.top(begin, FRAME, .115, height)
    rows, places = [points[:n]], []

    def pictured(flat, z):
        flat = upright.drawn_in(flat, edge, away, FRAME, PULL)
        return seen(view, middle, np.column_stack((np.vstack((flat, flat[:1])), np.append(z, z[0]))))

    places.append(pictured(points[:n, :2], points[:n, 2]))
    for share_ in (.68, .42, .22, .08, .015):
        flat = edge + (body - edge) * TURN_IN * share_
        z = height(flat)
        rows.append(np.column_stack((flat, z)))
        places.append(pictured(flat, z))
    # Under its widest line it goes round to the paper. A tip has nothing under it.
    for angle in np.deg2rad((9, 20, 33, 47, 62, 77, 90)):
        flat = edge + (body - edge) * (1 - np.cos(angle)) ** .8
        rows.append(np.column_stack((flat, rim + (FLOOR + .03 - rim) * np.sin(angle))))
        # The underside was not seen. It wears what lies just above it, folded down.
        places.append(pictured(edge + (body - edge) * .5 * angle, rim))
    worn = np.column_stack((upright.drawn_in(points[:, :2], edge, away, FRAME, PULL), points[:, 2]))
    made = upright.joined((points, faces, seen(view, middle, worn)), upright.wall(rows, places))
    for surface in made:
        surface.pos[:, :2] += middle
        parts.append(("food_har_gow", "Pictured shrimp dumpling", surface, look))


def siu_mai(one, view, middle, colour, look, strip, parts):
    """An open dumpling: a pleated wrapper round a filling, and roe on top."""
    tall = FLOOR + SIU_MAI["tall"]
    table = Table(view, middle, tall - .4)
    edge = table.line(one["line"], .115)
    away = upright.reaching(edge, FRAME)
    inside = view.drawn(one["line"])
    filling, roe = kinds(colour, inside)
    light = skin.level(colour)
    cm = table.cm
    # Out from the filling the wrapper turns over its frill and goes down.
    beyond = cv2.distanceTransform((~filling).astype(np.uint8), cv2.DIST_L2, 5) * cm
    within = cv2.distanceTransform(filling.astype(np.uint8), cv2.DIST_L2, 5) * cm
    on_roe = cv2.distanceTransform(roe.astype(np.uint8), cv2.DIST_L2, 5) * cm
    frill = np.exp(-((beyond - .1) / .12) ** 2) * (beyond > 0)
    small_ = ((skin.smooth(light, 2) - skin.smooth(light, 9)) / .07).clip(-1.2, 1.2)
    lumps = ((skin.smooth(light, 6) - skin.smooth(light, 22)) / .06).clip(-1, 1)
    beads = ((skin.smooth(light, 1.2) - skin.smooth(light, 3.2)) / .05).clip(-1, 1)
    mound = 1 - (1 - (within / within.max()).clip(0, 1)) ** 2
    field = tall + .12 * frill - 1.05 * np.maximum(beyond - .16, 0) ** 1.35
    field += np.where(filling, .5 * mound - .16 * np.exp(-(within / .14) ** 2) + (.05 * np.tanh(small_) + .07 * np.tanh(lumps)) * (within / .2).clip(0, 1), .05 * small_)
    field += .2 * (1 - (1 - (on_roe / .35).clip(0, 1)) ** 2) ** .5 + .05 * beads * (on_roe > .04)
    field = skin.smooth(field, 1.3)

    def height(flat):
        return solid.read(field, table.spot(flat))

    points, faces = upright.top(edge, FRAME, .108, height)
    n = len(edge)
    # The edge follows its frill, but smoothly, or the wall under it would be torn.
    points[:n, 2] = upright.around(points[:n, 2], reach=2).clip(tall - 1.3, tall)
    start, out = points[:n, 2], upright.out(edge)
    swell = side.swell(strip, 7, 40)
    turn = one["turn"]
    down = np.linspace(0, 1, 13) ** .9
    first = (tall - start) / SIU_MAI["tall"]
    share = first[None] + (1 - first[None]) * down[:, None]
    # The strip's own frill is above where the photographed one ends.
    spots = np.stack([upright.wound(n, [row * .9 + .06], 3, turn)[0] for row in share])
    folds = upright.strip_at(swell, spots)[:, :n]
    rows = []
    calm = upright.around(edge, reach=14)
    for i, (at, z) in enumerate(zip(down, start + (FLOOR + .03 - start) * down[:, None])):
        grip = min(1, at / .12)
        flat = edge + (calm - edge) * min(1, at * 2.2) * .7
        bulge = .10 * np.sin(np.pi * at ** .8) - .16 * at ** 4 - .02
        rows.append(np.column_stack((flat + out * (bulge * grip + .1 * folds[i] * grip * (1 - at ** 6))[:, None], z)))
    rows.append(rows[-1] - np.column_stack((out * .16, np.full(n, .03))))
    spots = np.concatenate((spots, spots[-1:]))
    worn = np.column_stack((upright.drawn_in(points[:, :2], edge, away, FRAME, PULL), points[:, 2]))
    top, wall = upright.joined((points, faces, seen(view, middle, worn)), upright.wall(rows, spots))
    top.pos[:, :2] += middle
    wall.pos[:, :2] += middle
    parts.append(("food_siu_mai", "Pictured siu mai", top, look))
    return wall, np.where(on_roe > .04, .05 * beads / cm, 0)


def floor(view, middle, reach, bare, paper, looks, parts):
    """Slats with gaps between them, and the round of paper that lies on them."""
    table = Table(view, middle, FLOOR)
    frame = solid.Frame(reach / solid.SPARE)
    y, x = np.mgrid[:SIZE, :SIZE].astype(float)
    flat = frame.place(np.stack((x, y), -1))
    spots = table.spot(flat).astype(np.float32)
    light = skin.smooth(cv2.remap(skin.level(bare).astype(np.float32), spots[..., 0], spots[..., 1], cv2.INTER_LINEAR), 2)
    centre = view.eye.place(np.array(paper[:2]), FLOOR) - middle
    on = np.clip((paper[2] * view.eye.cm - np.hypot(*np.moveaxis(flat - centre, -1, 0))) / .05, 0, 1)
    holes = np.clip((.16 - light) / .06, 0, 1)
    tall = FLOOR + .05 * on - np.where(on > 0, .12, .3) * holes + .02 * skin.smooth(np.random.default_rng(3).normal(size=on.shape), 40) * 40 * on
    points, faces = solid.bed(tall, frame, reach, 9000)
    made = solid.surface(points, faces, view.spots(points + (*middle, 0)))
    made.pos[:, :2] += middle
    name, look = looks["seen"]
    parts.append(("vessel", name, made, look))


FRAME = solid.Frame(8)


def lay(plan, marks, parts):
    whole, close = cv2.imread(str(plan["seen"] / "whole.png")), plan["close"]
    eye = Eye(plan["circle"], plan["radius"], CAMERA, LIP)
    strip = side.endless(side.even(side.unrolled(close, marks["wrapper"], 384, 118), by=.85))
    walls, own = [], None
    for number, steamer in enumerate(marks["steamers"], 1):
        view = View(eye, steamer["circle"])
        radius = steamer["circle"][2] * eye.cm
        middle = eye.place(np.array(steamer["circle"][:2]), LEDGE)
        photo = view.cut(whole)
        y, x = np.mgrid[:SIZE, :SIZE]
        away = np.hypot(x - SIZE / 2, y - SIZE / 2) * solid.SPARE / (SIZE / 2)
        within = away < (radius - 1.1) / radius
        colour = skin.unlit(photo, within, .35)
        covered = np.any([view.drawn(one["line"]) for one in steamer["pieces"]], axis=0)
        hole = cv2.dilate(covered.astype(np.uint8), np.ones((17, 17))) > 0
        paper = view.drawn(circled(steamer["paper"], -3))
        soft = skin.smooth(within.astype(float), 3)[..., None]
        bare = skin.fill(colour * soft + photo * (1 - soft), hole, paper, 9).astype(float)
        # The paper is thin: it takes on the shade of the slats, which the app lays on it again.
        bare = (bare * (1 + .22 * skin.smooth(paper.astype(float), 2)[..., None])).clip(0, 255)
        flat = np.zeros((SIZE, SIZE))
        bumps = skin.grain(flat, bare, fine=.5)
        seen_ = Material(1., (small(skin.crisp(bare))[..., ::-1], small(bumps), small(skin.shine(np.full((SIZE, SIZE), .7)), 256)), .8, 1., .8)
        if number == 1:
            rings = hoops(whole, [one["circle"] for one in marks["steamers"]], 34)
            own = Material(.62, (rings[..., ::-1], skin.grain(np.zeros(rings.shape[:2]), rings, fine=.35), None), .6, 1., .8)
        looks = {"seen": (f"Bamboo and paper {number}", seen_), "bamboo": ("Bamboo hoops", own)}
        vessel(view, middle, radius, looks, parts)
        floor(view, middle, radius - 1.07, bare, steamer["paper"], looks, parts)
        rough = np.full((SIZE, SIZE), .34) - .1 * (skin.level(colour) - .5)
        food = Material(1., (small(skin.crisp(colour))[..., ::-1], np.zeros((SMALL, SMALL, 3)), small(skin.shine(rough), 380)), 1., 1., .8)
        tall = np.zeros((SIZE, SIZE))
        for one in steamer["pieces"]:
            if steamer["kind"] == "har gow":
                har_gow(one, view, middle, colour, food, parts)
            else:
                wall, beads = siu_mai(one, view, middle, colour, food, strip, parts)
                walls.append(wall)
                tall += beads
                ring = view.drawn(one["line"]) & ~kinds(colour, view.drawn(one["line"]))[0]
                one["tone"] = colour[ring].mean(0)
        food.texture[1][:] = small(skin.grain(tall, colour, fine=.8))
    # One strip serves all wrappers, in the light of the picture from above.
    tones = [one["tone"] for steamer in marks["steamers"] for one in steamer["pieces"] if "tone" in one]
    if walls:
        goal = np.mean(tones, axis=0)
        mean = strip[:140].reshape(-1, 3).mean(0)
        strip = strip * (goal / mean) ** .8
        look = Material(1., (skin.crisp(strip)[..., ::-1], skin.grain(np.zeros(strip.shape[:2]), strip, fine=.7),
                             skin.shine(np.full((64, 64), .36))), 1., 1., .8)
        parts += [("food_siu_mai", "Pictured wrapper", wall, look) for wall in walls]
