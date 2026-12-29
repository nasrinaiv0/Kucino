"""Thick blocks tied with a cord: braised pork whose sides show its layers of skin, fat and meat.

From above a photograph shows the tops and the cord, but hardly a side. The layers come from the
close picture of the same dish, laid flat and carried round the four sides. The cord is taken out
of the skin under it and laid back on as strands that are round, cross in a knot and run over the
edge. Centimetres, +Z up, like solid.py.
"""
import cv2
import numpy as np

import skin
import solid
from grow import ahead, grow, lit
from model import Material, Surface, signed, unit

SIZE = skin.SIZE
SHEET, WIDE, HIGH = 1024, 512, 256   # eight sides on one sheet, two in a row
SIDE, RINGS, EDGE, DOWN = 46, 20, 6, 34
ROUND = .24     # how round the edge of the skin is
SUNK = .5       # how far a block goes on under the sauce
# How the layers stand out and fall back, from the skin down: skin, fat, meat, fat, meat, fat.
LAYERS = np.array(((0, 0), (.1, .02), (.24, .03), (.34, -.03), (.42, -.09), (.52, -.11), (.6, 0), (.76, .05),
                   (.86, -.03), (.93, -.12), (1, -.08)))
STRAND, STRANDS, AROUND = .06, 3, 5


def lamps(picture, over=.16):
    """Where a lamp is mirrored: lighter than its surroundings and nearly without colour."""
    light = skin.level(picture)
    near = skin.level(cv2.medianBlur(picture.clip(0, 255).astype(np.uint8), 41).astype(float))
    grey = 1 - np.ptp(picture, axis=2) / np.maximum(picture.max(2), 1)
    spot = ((light > near + over * .5) & (grey > .42)) | ((light > .62) & (grey > .3))
    return cv2.dilate(spot.astype(np.uint8), np.ones((7, 7))) > 0


def wrinkles(shape, seed=2):
    """The small waves of glazed skin, in pixels of height. They break a lamp into many lights."""
    chance = np.random.default_rng(seed).normal(size=shape)
    waves = [skin.smooth(chance, reach) * reach * high for reach, high in ((4, 2.4), (9, 6.5), (18, 7.))]
    return sum(waves)


def glazed(picture, cord, lamp):
    """Glazed skin without the cord and without most of the lamp.

    It is smooth, so where something hid it the colours around run on into each other. A third of the
    lamp stays: its broken lights are the wrinkles of the glaze, and without them the skin looks dry."""
    # Beside a lamp and beside the cord the colour is already greyed or shaded.
    known = ~cv2.dilate((cord | lamp).astype(np.uint8), np.ones((5, 5))).astype(bool)
    known &= lit(picture, known, .6)
    run = ahead(picture, known, 26)
    for reach in (12, 6):
        share = cv2.GaussianBlur(known.astype(np.float32), (0, 0), reach)[..., None]
        near = cv2.GaussianBlur((picture * known[..., None]).astype(np.float32), (0, 0), reach) / np.maximum(share, 1e-6)
        run += (near - run) * np.clip(share * 4, 0, 1)
    hidden = np.clip(skin.smooth(cord.astype(float), 5.) * 1.7, 0, 1)[..., None]
    dull = skin.smooth(lamp.astype(float), 1.5)[..., None] * .68
    calm = picture + (run - picture) * dull
    # The shade of the cord and of the edge is made anew by the forge.
    calm += np.clip(run * .62 - calm, 0, None) * .8
    return calm + (run - calm) * hidden


def paler(picture, keep):
    """Less colour, as bright as before. The light in the app is warm and would make it orange."""
    return skin.level(picture)[..., None] * 255 * (1 - keep) + picture * keep


def ribbon(shape, lines, width):
    """The spots within `width` of any of these lines."""
    drawn = np.zeros(shape, np.uint8)
    for line in lines:
        cv2.polylines(drawn, [np.round(line).astype(np.int32)], False, 1, int(width))
    return drawn > 0


def layers(close, plan):
    """The side of a block, laid flat from the close picture: along the block, and from the skin down."""
    top, low = np.array(plan["top"], float), np.array(plan["low"], float)
    x = np.linspace(max(top[0, 0], low[0, 0]), min(top[-1, 0], low[-1, 0]), WIDE)
    down = np.linspace(0, 1, HIGH)[:, None]
    y = np.interp(x, *top.T) * (1 - down) + np.interp(x, *low.T) * down
    across = np.broadcast_to(x, y.shape)
    # The picture is larger than the sheet, so it is softened by as much before it is read.
    soft = cv2.GaussianBlur(close, (0, 0), .8)
    laid = cv2.remap(soft, across.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC).astype(float)
    hidden = cv2.remap(ribbon(close.shape[:2], [plan["cord"]], 92).astype(np.uint8), across.astype(np.float32),
                       y.astype(np.float32), cv2.INTER_NEAREST) > 0
    blue, green, red = np.moveaxis(laid, -1, 0)
    leaf = cv2.dilate((green > red * .92).astype(np.uint8), np.ones((9, 9))) > 0
    return grow(laid, ~(hidden | leaf | lamps(laid, .32)), np.ones(laid.shape[:2], bool), 5, block=18, level=30.)


def sheet_of_sides(strip, tops, seeds):
    """Four sides for each block. Each is the mirror of its neighbour, so the layers meet at the corners."""
    sheet = np.zeros((SHEET, SHEET, 3), np.float32)
    down, along = np.mgrid[:HIGH, :WIDE].astype(np.float32)
    for block, (edges, seed) in enumerate(zip(tops, seeds)):
        for side in range(4):
            turn = (side + along / WIDE) / 4 * 2 * np.pi
            # Layers wander, and never the same way on two sides.
            wander = HIGH * (.035 * np.sin(turn + seed) + .022 * np.sin(3 * turn + 2.1 * seed))
            there = along if (side + block) % 2 else WIDE - 1 - along
            y = (down + wander * np.clip(down / 40, 0, 1)).clip(0, HIGH - 1)
            one = cv2.remap(strip.astype(np.float32), there, y.astype(np.float32), cv2.INTER_LINEAR)
            # The skin on the edge is the skin of the top, and turns into that of the side.
            share = np.clip(1 - down / (.42 / 3.3 * HIGH), 0, 1)[..., None] ** 1.2
            one = one * (1 - share) + edges[side][None] * share
            row, column = (block * 4 + side) // 2 * HIGH, side % 2 * WIDE
            sheet[row:row + HIGH, column:column + WIDE] = one
    return sheet.astype(float)


def outline(corners, frame):
    """The edge of a block from above, anticlockwise, with soft corners. Four sides of SIDE steps."""
    corners = frame.place(corners)
    x, y = corners.T
    if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() < 0:
        corners = corners[::-1]
    fine = 12
    share = np.linspace(0, 1, SIDE * fine, endpoint=False)[:, None]
    # A side is never quite straight: it bellies out a little between its corners.
    line = []
    for a, b in zip(corners, np.roll(corners, -1, 0)):
        out = unit(np.array((b - a)[::-1] * (1, -1))[None])
        line.append(a + (b - a) * share + out * .1 * np.sin(np.pi * share))
    line = np.vstack(line)
    soft = np.stack([np.convolve(np.tile(line[:, i], 3), cv2.getGaussianKernel(61, 9).ravel(), "same") for i in (0, 1)], -1)
    line = soft[len(line):2 * len(line)][::fine]
    ahead = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    return line, unit(np.stack((ahead[:, 1], -ahead[:, 0]), -1))


def apart(points, a, b):
    """How far spots lie from the line between two places."""
    along = b - a
    share = np.clip(((points - a) @ along) / (along @ along), 0, 1)
    return np.linalg.norm(points - a - share[..., None] * along, axis=-1)


class Block:
    """A block that stands in its sauce: `line` round its top, `lie` how high its skin is anywhere."""

    def __init__(self, plan, frame, level, tall):
        self.line, self.out = outline(plan["corners"], frame)
        self.middle = self.line.mean(0)
        self.tall = level + plan.get("tall", tall)
        self.level = level
        self.knot = frame.place(plan["knot"])
        self.ends = frame.place(plan["cord"])
        self.tails = frame.place(plan["tails"]) if "tails" in plan else np.zeros((0, 2))
        self.reach = np.linalg.norm(self.line - self.middle, axis=1).max()

    def lie(self, points):
        """The skin swells between the arms of the cord, which presses into it."""
        away = np.linalg.norm(points - self.middle, axis=-1) / self.reach
        near = np.min([apart(points, self.knot, end) for end in self.ends], axis=0)
        return self.tall + .12 * (1 - away ** 2) - .13 * np.exp(-(near / .3) ** 2)

    def body(self, frame, block, crust):
        """Two closed skins: the top as the camera saw it, and the sides with their layers."""
        count = len(self.line)
        inner = 1 - (1 - np.linspace(0, 1, RINGS + 1)) ** 1.35
        flat = self.line - self.out * ROUND
        top = self.middle + (flat - self.middle) * inner[:, None, None]
        rows = [np.dstack((top, self.lie(top)))]
        base = self.lie(flat)
        turn = np.linspace(0, np.pi / 2, EDGE + 1)[1:]
        edge = flat + self.out * (ROUND * np.sin(turn))[:, None, None]
        rows.append(np.dstack((edge, base - ROUND * (1 - np.cos(turn))[:, None])))
        whole = np.vstack(rows)
        cut = RINGS + 1 + EDGE // 2
        # The last hair of the skin in a photograph is its shadow, so the edge is read from further in.
        tuck = .1 * np.clip((np.arange(len(whole)) - RINGS + 4) / 6, 0, 1)
        spots = frame.spot(whole[..., :2] - self.out * tuck[:, None, None])
        upper = closed(whole[:cut + 1], spots[:cut + 1], count)

        # Down the side. A seam at each corner lets every side have its own stretch of the sheet.
        share = np.linspace(0, 1, DOWN + 1)[1:]
        foot = self.level - SUNK
        start = whole[-1]
        down = start[:, 2] - (start[:, 2] - foot) * share[:, None]
        skirt = np.vstack((whole[cut:], np.dstack((np.broadcast_to(start[:, :2], (DOWN, count, 2)), down))))
        walk = np.vstack((np.zeros((1, count)), np.cumsum(np.linalg.norm(np.diff(skirt, axis=0), axis=2), axis=0)))
        depth = (walk / walk[-1]).clip(0, 1)
        parts = []
        for side in range(4):
            pick = np.arange(side * SIDE, (side + 1) * SIDE + 1) % count
            along = np.linspace(.004, .996, SIDE + 1)
            row, column = (block * 4 + side) // 2 * HIGH, side % 2 * WIDE
            spots = np.dstack((column + np.broadcast_to(along, (len(skirt), SIDE + 1)) * WIDE,
                               row + (.004 + .992 * depth[:, pick]) * HIGH))
            # At a corner both sides are pushed alike, or it would open.
            inner = np.clip(np.minimum(along, 1 - along) / .07, 0, 1)
            push = np.interp(depth[:, pick], *LAYERS.T) + solid.read(crust, spots) * inner
            push *= np.clip((depth[:, pick] - .02) / .1, 0, 1)
            points = skirt[:, pick].copy()
            points[..., :2] += self.out[pick] * push[..., None]
            parts.append((points, spots))
        return upper, parts


def closed(points, spots, count):
    """A ringed grid whose last column meets its first."""
    return np.concatenate((points, points[:, :1]), 1), np.concatenate((spots, spots[:, :1]), 1)


def woven(grids):
    """Grids of spots as one surface. Corners at the same place share how light meets them."""
    points, spots, faces, total = [], [], [], 0
    for place, spot in grids:
        index = total + np.arange(place[..., 0].size).reshape(place.shape[:2])
        a, b, c, d = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
        faces += [np.stack((a, d, c), -1).reshape(-1, 3), np.stack((a, c, b), -1).reshape(-1, 3)]
        points.append(place.reshape(-1, 3))
        spots.append(spot.reshape(-1, 2))
        total += index.size
    points, spots, faces = np.vstack(points), np.vstack(spots), np.vstack(faces)
    same = np.unique(points.round(4), axis=0, return_inverse=True)[1].ravel()
    x, y, z = points[faces].transpose(1, 0, 2)
    weight = np.cross(y - x, z - x)
    keep = np.linalg.norm(weight, axis=1) > 1e-9
    total = np.zeros((same.max() + 1, 3))
    for column in faces.T:
        np.add.at(total, same[column], weight)
    return points, unit(total[same]), spots, faces[keep]


def tube(path, up, thick, wide=1.):
    """A strand along `path`, `wide` times as wide as it is thick, lying flat against `up`."""
    ahead = unit(np.gradient(path, axis=0))
    side = unit(np.cross(ahead, up))
    rise = np.cross(side, ahead)
    a = np.linspace(0, 2 * np.pi, AROUND, endpoint=False)
    thick = np.broadcast_to(thick, len(path))[:, None, None]
    points = path[:, None] + thick * (side[:, None] * wide * signed(np.cos(a), .8)[None, :, None]
                                      + rise[:, None] * signed(np.sin(a), .8)[None, :, None])
    # A cut end is closed, so nobody looks into it.
    points = np.concatenate((points, np.repeat(path[-1:, None], AROUND, 1)))
    return points


def strands(block, rng):
    """The cord: ribbons of a few strands from the knot over the edge, the knot, and its loose ends."""
    found = []

    def bundle(path, up, taper=0.):
        ahead = unit(np.gradient(path, axis=0))
        side = unit(np.cross(ahead, up))
        share = np.linspace(0, 1, len(path))[:, None]
        for i in range(STRANDS):
            shift = (i - (STRANDS - 1) / 2) * STRAND * 1.75
            sway = shift + .02 * np.sin(share * rng.uniform(5, 11) + rng.uniform(0, 6))
            gather = .35 + .65 * np.clip(share / .3, 0, 1)
            lift = .018 * np.sin(share * rng.uniform(4, 9) + rng.uniform(0, 6)) + (i == 1) * .018
            line = path + side * sway * gather + up * lift
            thick = STRAND * rng.uniform(.88, 1.12) * (1 - taper * share[:, 0] ** 8)
            found.append(tube(line, up, thick, 1.15))

    for end in block.ends:
        near = np.linalg.norm(block.line - end, axis=1).argmin()
        out = block.out[near]
        edge = block.line[near]
        share = np.linspace(0, 1, 18)[:, None]
        flat = block.knot + (edge - out * ROUND - block.knot) * share
        on = np.column_stack((flat, block.lie(flat) + .045))
        turn = np.linspace(0, np.pi / 2, 6)[1:]
        over = ROUND + .05
        round_ = np.column_stack((edge - out * ROUND + out * (over * np.sin(turn))[:, None],
                                  on[-1, 2] - over * (1 - np.cos(turn))))
        down = np.linspace(0, 1, 7)[1:, None]
        fall = round_[-1] + down * (*(out * -.02), block.level - .35 - round_[-1, 2])
        path = np.vstack((on, round_, fall))
        up = np.vstack((np.tile((0, 0, 1.), (len(on), 1)),
                        np.column_stack((out * np.sin(turn)[:, None], np.cos(turn))),
                        np.tile((*out, 0.), (len(fall), 1))))
        bundle(path, up)
    middle = np.array((*block.knot, block.lie(block.knot[None])[0] + .1))
    for tail in block.tails:
        share = np.linspace(0, 1, 14)[:, None]
        flat = block.knot + (tail - block.knot) * share
        path = np.column_stack((flat, middle[2] + .05 + .1 * np.sin(np.pi * share[:, 0] * .8) - .03 * share[:, 0]))
        bundle(path, np.tile((0, 0, 1.), (len(path), 1)), .3)
    # Three turns round the crossing, pulled tight: a trefoil, which is what this knot is.
    t = np.linspace(0, 2 * np.pi, 84)
    lean = rng.uniform(0, np.pi)
    for shift in (-.045, .045):
        ring = np.stack(((2 + np.cos(3 * t)) * np.cos(2 * t + lean), (2 + np.cos(3 * t)) * np.sin(2 * t + lean),
                         1.05 * np.sin(3 * t)), -1)
        path = middle + ring * (.098, .098, .1) + np.array((0, 0, .05))
        up = unit(ring * (1, 1, 2.) + (0, 0, .4))
        found.append(tube(path + np.cross(unit(np.gradient(path, axis=0)), up) * shift, up, .062))
    return found


def straw(photo, a, b, width=8):
    """A stretch of the photographed cord as a small picture that repeats along its length."""
    a, b = np.array(a, float), np.array(b, float)
    along = (b - a) / np.linalg.norm(b - a)
    across = np.array((-along[1], along[0]))
    x, y = np.meshgrid(np.linspace(0, 1, 128), np.linspace(-width / 2, width / 2, 64))
    spots = a + (b - a) * x[..., None] + across * y[..., None]
    laid = cv2.remap(photo, spots[..., 0].astype(np.float32), spots[..., 1].astype(np.float32), cv2.INTER_CUBIC)
    laid = laid.astype(float)
    # Its own lines along the straw stay. The shade that a lamp laid over it goes.
    laid *= (laid.mean() / np.maximum(cv2.GaussianBlur(laid.mean(2), (0, 0), 14), 1))[..., None] ** .7
    return np.hstack((laid, laid[:, ::-1]))


def tied(plan, photo, colour, close, frame, level):
    """Blocks and cords as surfaces with their materials, and the picture their tops wear."""
    blocks = [Block(one, frame, level, plan["tall"]) for one in plan["blocks"]]
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    for block in blocks:
        cv2.fillPoly(drawn, [frame.spot(block.line).round().astype(np.int32)], 1)
    lines = [(one["knot"], end) for one in plan["blocks"] for end in [*one["cord"], *one.get("tails", [])]]
    cord = ribbon((SIZE, SIZE), lines, 24).astype(np.uint8)
    for one in plan["blocks"]:
        cv2.circle(cord, one["knot"], 24, 1, -1)
    inside = cv2.erode(drawn, np.ones((9, 9))) > 0
    wanted = cv2.dilate(drawn, np.ones((25, 25))) > 0
    row, column = (np.s_[max(n.min() - 2, 0):n.max() + 3] for n in np.nonzero(wanted))
    top = colour.copy()
    outside = (cord > 0) | ~inside
    top[row, column] = glazed(colour[row, column], outside[row, column], lamps(photo.astype(float))[row, column])

    # The glaze is a deep red brown. Its lamps, now gone, had made the photograph lighter than it is.
    top = paler(top, .94) * (.86, .8, .88)

    strip = layers(close, plan["side"])
    # Two photographs, one piece of meat: the layers take on the tone that the tops have.
    tone = np.median(top[inside], axis=0)
    strip *= 1 + plan.get("warm", .03) * (tone / tone.mean() - 1) * (strip.mean((0, 1)).mean() / strip.mean((0, 1)))
    edges = []
    for block in blocks:
        line = frame.spot(block.line - block.out * .16)
        fine = np.arange(4 * WIDE) / WIDE * SIDE
        line = np.stack([np.interp(fine, np.arange(len(line) + 1), np.append(line[:, i], line[0, i])) for i in (0, 1)], -1)
        edges.append(np.stack([solid.read(skin.smooth(top[..., i], 1.5), line) for i in range(3)], -1).reshape(4, WIDE, 3))
    sides = sheet_of_sides(paler(strip * (1.04, .95, 1.02), .82).clip(0, 255), edges, (.7, 3.9))
    light = skin.level(sides)
    crust = ((skin.smooth(light, 2) - skin.smooth(light, 12)) * .5).clip(-.09, .09)

    def look(picture, rough, fine, wave):
        shown, waves = skin.level(picture), wrinkles(picture.shape[:2]) * wave
        # The glaze on top is half a liquid, thicker here than there. A side is rougher, or it would run like sauce.
        dull = (rough + .3 * (.35 - shown)).clip(.29, .6) if wave < 1 else rough + .02 * waves / waves.std()
        gleam = skin.shine(dull.clip(.215, .6))
        return Material(1., (skin.crisp(picture)[..., ::-1], skin.grain(waves, picture, fine=fine),
                             cv2.resize(gleam, (SHEET // 2,) * 2, interpolation=cv2.INTER_AREA)), 1., 1., .8)

    skins, flanks, cords, tones = [], [], [], []
    rng = np.random.default_rng(8)
    for i, block in enumerate(blocks):
        upper, parts = block.body(frame, i, crust)
        skins.append(upper)
        flanks += parts
        for line in strands(block, rng):
            line = np.concatenate((line, line[:, :1]), 1)
            walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(line[:, 0], axis=0), axis=1)))
            across = np.linspace(0, 1, line.shape[1])
            spots = np.dstack(np.meshgrid(across * .5 + rng.uniform(0, .5), walk / 2.6 + rng.uniform(0, 1), indexing="xy"))
            cords.append((line, spots[..., ::-1] * SIZE))
            tones.append(np.full((line[..., 0].size, 3), 255 * rng.uniform(.66, .96)))
    fibre = straw(photo, *plan["straw"])
    fibre = (paler(fibre * (1, .95, 1.03), .8) * 1.05 + .5 * (fibre - fibre.mean((0, 1)))).clip(0, 255)
    found = []
    for node, name, grids, material, shade in (
            ("food_pork", "Pictured pork", skins, look(top, .25, .5, 1.5), None),
            ("food_pork", "Pictured pork layers", flanks, look(sides, .32, 1., .3), None),
            ("food_cord", "Pictured cord", cords, Material(.55, (fibre[..., ::-1], None, None), 1., 1., .8), tones)):
        points, facing, spots, faces = woven(grids)
        white = np.full((len(points), 3), 255.) if shade is None else np.vstack(shade)
        found.append((node, name, Surface(points, facing, white, spots / SIZE, faces), material))
    return found
