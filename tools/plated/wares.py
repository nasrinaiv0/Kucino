"""What a vessel is made of, where its photograph alone does not carry it: brushed metal, cast iron, a wall
that a photograph from above can only smear, and a lacquered tray with square corners.

The light that a photograph of metal shows is the light of its own room, so the metal is given its bare
colour here, and the viewer (metal.ts) draws the sweep of light on it from the light in the app.
"""
import cv2
import numpy as np

import bodies
import skin
import solid
from model import Material

SIZE = solid.SIZE
# `strong` is how much of a mirror it is, `worn` how blotched, `lines` how clearly each scratch is seen.
METALS = {
    "spun": dict(rough=.34, strong=.72, worn=.5, lines=.5),         # Turned on a wheel: its scratches run round the middle.
    "brushed": dict(rough=.3, strong=.75, worn=.35, lines=.55, turn=0),    # Its scratches run one way; `turn` is that way in degrees.
}


def shines(metal):
    return bool(metal) and metal.get("sort", "spun") in METALS


def marks(metal):
    """What the viewer is told, as whole numbers and shares in the material's own notes."""
    one = METALS[metal.get("sort", "spun")] | metal
    return [round(float(one[k]), 3) for k in ("strong", "worn", "lines")] + [round(float(one["turn"]), 1) if "turn" in one else -1]


def cloud(size, scale, seed):
    """Soft blotches on a square that repeats without a seam, about -2 to 2."""
    field = np.random.default_rng(seed).normal(size=(size, size)).astype(np.float32)
    pad = int(min(scale * 4, size))
    field = cv2.GaussianBlur(np.pad(field, pad, "wrap"), (0, 0), scale)[pad:-pad, pad:-pad]
    return field / field.std()


def metal(one, photo, covered, away, half):
    """The bare metal inside: one colour with the stains of use, and where it is duller."""
    one = METALS[one.get("sort", "spun")] | one
    free = (away < half * .93) & ~(cv2.dilate(covered.astype(np.uint8), np.ones((25, 25))) > 0)
    tone = np.array(one["tone"][::-1], float) if "tone" in one else np.quantile(photo[free if free.sum() > 500 else away < half * .95], .6, axis=0)
    stain = cloud(SIZE, 46, 3) * .6 + cloud(SIZE, 15, 4) * .4
    fine = cloud(SIZE, 1.1, 5)
    plate = tone * (1 + one["worn"] * (.05 * stain + .012 * fine))[..., None]
    # Its turned edge is rubbed brighter than its floor.
    plate = plate * (1 + .12 * np.clip(1 - np.abs(away / half - .975) / .03, 0, 1))[..., None]
    rough = one["rough"] * (1 + one["worn"] * .28 * stain)
    flat = np.dstack((np.full((SIZE, SIZE), 127.5),) * 2 + (np.full((SIZE, SIZE), 255.),))
    return plate.clip(0, 255)[..., ::-1], flat, skin.shine(cv2.resize(rough.astype(np.float32), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))


def outside(one, glaze):
    """The outside of a metal vessel on its repeating square: smooth metal, or iron as it came out of the sand."""
    size = len(glaze)
    if shines(one):
        tone = np.array(one["tone"], float) if "tone" in one else glaze.mean((0, 1))
        return (tone * (1 + .03 * cloud(size, 9, 2))[..., None]).clip(0, 255), None, None
    # Cast iron: fine grains and here and there a pit, under black seasoning that is worn on the grains.
    size = 256
    grains, pits = cloud(size, 1.1, 6) * .55 + cloud(size, 2.4, 7) * .5, cloud(size, 1.7, 8)
    tall = grains * .8 - np.clip(pits - 1.5, 0, 2) * 2.4
    strong = one.get("grain", 1.)
    wide = np.pad(tall, 2, "wrap")
    across, down = np.gradient(wide, axis=1)[2:-2, 2:-2], np.gradient(wide, axis=0)[2:-2, 2:-2]
    normal = np.dstack((-across * strong, -down * strong, np.full_like(tall, 1.)))
    bumps = normal / np.linalg.norm(normal, axis=2, keepdims=True) * 127.5 + 127.5
    tone = np.array(one["tone"], float) if "tone" in one else glaze.mean((0, 1))
    colour = tone * (1 + .09 * np.clip(tall, -3, 2) + .05 * cloud(size, 20, 9))[..., None]
    return colour.clip(0, 255), bumps, None


def walled(one, rim, section, turns, frame, photo, covered, look, rough):
    """The inside of a vessel in two parts: its floor wears the photograph, its wall a picture that was laid out
    along the wall. On that a colour changes round the vessel as slowly as light does, never in stripes."""
    one = one if isinstance(one, dict) else {}
    r, z = np.asarray(section, float).T
    steep = np.abs(np.gradient(z)) / np.maximum(np.hypot(np.gradient(r), np.gradient(z)), 1e-6)
    # The path runs from under the lip over it and down the wall to the middle. The floor begins where it lies flat for good.
    from_ = next((i for i in range(len(r)) if (steep[i:] < one.get("steep", .5)).all()), len(r) - 2)
    from_ = int(np.clip(from_, 3, len(r) - 2))
    path = section[:from_ + 1]
    high, wide = 192, 1536
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1)))
    share = walk / walk[-1]
    parts = [("vessel", "Glazed inside", rim.turn(section[from_:], turns, lambda at: frame.spot(at[..., :2])), look)]
    # Where on the photograph each place of the laid-out picture stands.
    rows = np.linspace(0, 1, high)
    fine = np.column_stack([np.interp(rows, share, path[:, k]) for k in (0, 1)])
    ring = []
    grab = lambda at: ring.append(at[..., :2].copy()) or frame.spot(at[..., :2])
    rim.turn(fine, turns, grab)
    at = ring[0].astype(np.float32)
    spots = frame.spot(np.stack([cv2.resize(at[..., k], (wide, high), interpolation=cv2.INTER_LINEAR) for k in (0, 1)], -1)).astype(np.float32)
    read = lambda field: cv2.remap(field.astype(np.float32), spots[..., 0], spots[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    seen, food = read(photo), read(cv2.dilate(covered.astype(np.uint8), np.ones((9, 9))).astype(np.float32))
    bare = np.clip(1 - food * 1.5, 0, 1)
    if one.get("even"):
        # A thrown pot: its glaze has one colour at each height all the way round, darker in the grooves than on the ribs.
        base = np.empty_like(seen)
        for row in range(high):
            free = np.flatnonzero(bare[row] > .5) if (bare[row] > .5).sum() > 40 else np.arange(wide)
            some = free[np.argsort(seen[row, free].sum(1))]
            base[row] = np.median(seen[row, some[int(.2 * len(some)):int(.75 * len(some)) + 1]], 0)
        base = cv2.GaussianBlur(base, (1, 0), 0, sigmaY=2.2) * one.get("light", 1.)
    elif "tone" in one:
        base = np.broadcast_to(np.array(one["tone"][::-1], np.float32), seen.shape).copy()
    else:
        # Round the vessel by a twelfth of a turn, and a little up and down: what is left is the glaze and its broad light.
        pad = wide // 4
        around = lambda f: cv2.GaussianBlur(np.pad(f, ((0, 0), (pad, pad)) + ((0, 0),) * (f.ndim - 2), "wrap"), (0, 0), sigmaX=wide / one.get("round", 24), sigmaY=5)[:, pad:-pad]
        middle = np.median(seen, 1, keepdims=True)
        # A sprig, a splash or a lamp that is mirrored in the wall is not the wall.
        near = np.exp(-(np.linalg.norm(seen - middle, axis=2) / 46) ** 2) * bare + 1e-3
        base = around(seen * near[..., None]) / around(near)[..., None]
    size = cv2.resize(cloud(1024, 1.5, 12), (int(wide), 1024))[:high] * .5 + cv2.resize(cloud(1024, 5, 13), (int(wide), 1024))[:high] * .5
    own = base * (1 + one.get("grain", .03) * size)[..., None]
    # On the lip, which the camera sees straight from above, the photograph is right as it is.
    flat = np.interp(rows, share, steep[:from_ + 1])
    lip = np.clip((.62 - flat) / .3, 0, 1) * (rows < .5) * (np.interp(rows, share, path[:, 0]) < rim.radius * .995)
    lip = (cv2.GaussianBlur(lip.reshape(-1, 1).astype(np.float32), (1, 0), 0, sigmaY=2)) * bare
    # And the lowest strip goes over into the photograph on the floor.
    low = np.clip((rows - .93) / .07, 0, 1)[:, None]
    mix = np.maximum(lip, low)[..., None]
    picture = own * (1 - mix) + seen * mix
    bumps = None
    if one.get("ribs"):
        # The ribs of the wheel, and the pinholes and grains of the glaze.
        walked = rows * walk[-1]
        rib = np.sin(walked / one.get("apart", .55) * 2 * np.pi)[:, None] * 1.6
        grains = cv2.resize(cloud(1024, 1.6, 21), (wide * 2, 1024))[:high, :wide] * .45 - np.clip(cv2.resize(cloud(1024, 2.4, 22), (wide * 2, 1024))[:high, :wide] - 1.6, 0, 2) * 2.2
        bumps = skin.grain((rib + grains) * one["ribs"], np.zeros_like(picture), relief=1., fine=0)
        picture = picture * (1 + .1 * np.clip(grains, -2, 1.5) * one["ribs"])[..., None]
    rough = one.get("rough", rough)

    def laid(points):
        u, v = np.meshgrid(np.linspace(0, 1, points.shape[1]), share)
        return np.stack((u, v), -1) * SIZE
    parts.append(("vessel", "Glazed inside wall", rim.turn(path, turns, laid), Material(rough, (picture.clip(0, 255)[..., ::-1], bumps, None), 1., 1., .7)))
    return parts


def wooden(tone, seed, size=1024, grain=1.):
    """Lacquered wood on a square that repeats: long pores that the lacquer has not filled, all running across."""
    pick = np.random.default_rng(seed)
    pores = np.zeros((size, size), np.float32)
    for _ in range(int(1500 * grain)):
        y, x, long = pick.integers(size), pick.integers(size), int(pick.gamma(2.2, 34) + 12)
        lean = pick.normal(0, .012)
        k = np.arange(long)
        fade = np.sin(np.pi * (k + .5) / long) ** .5 * pick.uniform(.35, 1)
        pores[(y + (k * lean).astype(int)) % size, (x + k) % size] = fade
    pores = cv2.GaussianBlur(np.pad(pores, 8, "wrap"), (0, 0), sigmaX=1.4, sigmaY=.8)[8:-8, 8:-8]
    broad = np.pad(pick.normal(size=(size, size)).astype(np.float32), ((64, 64), (256, 256)), "wrap")
    broad = cv2.GaussianBlur(broad, (0, 0), sigmaX=90, sigmaY=7)[64:-64, 256:-256]
    broad /= broad.std()
    light = np.array(tone, float) * (1 + .1 * broad)[..., None] + 26 * np.clip(pores, 0, 1)[..., None] * grain
    down = np.gradient(pores - .1 * broad, axis=0)
    normal = np.dstack((np.zeros_like(down), down * 1.1, np.ones_like(down)))
    rough = .36 + .24 * np.clip(pores, 0, 1) + .03 * broad
    return light.clip(0, 255), normal / np.linalg.norm(normal, axis=2, keepdims=True) * 127.5 + 127.5, skin.shine(rough)


def board(corners, high, low, edge, step):
    """One side of a frame, cut at an angle where it meets the next. `corners` run outer a, outer b, inner b, inner a."""
    a, b, c, d = np.array(corners, float)
    count = max(3, int(np.linalg.norm(b - a) / step))
    long = np.linspace(0, 1, count)[:, None]
    outer, inner = a + (b - a) * long, d + (c - d) * long
    s = np.linspace(0, np.pi / 2, 4)
    wide = np.linalg.norm(d - a)
    e = edge / wide
    # Up the outside, over the top and down the inside, each corner a little rounded.
    path = [(0, 0), (0, high * .5)] + [(e - e * np.cos(t), high - edge + edge * np.sin(t)) for t in s] + [(.5, high)]
    path += [(1 - e + e * np.sin(t), high - edge + edge * np.cos(t)) for t in s] + [(1, (high + low) / 2), (1, low - .05)]
    rows = np.stack([np.column_stack((outer + (inner - outer) * p, np.full(count, z))) for p, z in path])
    index = np.arange(rows[..., 0].size).reshape(rows.shape[:2])
    p, q, s_, t = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
    faces = np.concatenate((np.stack((p, q, s_), -1).reshape(-1, 3), np.stack((p, s_, t), -1).reshape(-1, 3)))
    points = rows.reshape(-1, 3)
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.array([(x * wide, z) for x, z in path]), axis=0), axis=1)))
    way = (b - a) / np.linalg.norm(b - a)
    places = np.column_stack(((points[:, :2] - a) @ way, np.repeat(walk, count)))
    return points, faces, places


def tray(one, frame, reach):
    """A straight tray: a floor of one plank and a raised frame of four, with corners as square as the photograph shows.

    `line` are the four outer corners on parts.jpg, or `size` its width and depth in centimetres. Gives back its
    parts, how high its floor lies, how high it all stands for a paper that hangs over its edge, and the level."""
    high, low, wide = one.get("high", 1.8), one.get("floor", .5), one.get("wall", .7)
    if "line" in one:
        outer = frame.place(np.array(one["line"], float) / 1.6)
        x, y = outer.T
        if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() < 0:
            outer = outer[::-1]
    else:
        w, d = np.array(one["size"], float) / 2
        outer = np.array(((-w, -d), (w, -d), (w, d), (-w, d))) + np.array(one.get("at", (0, 0)))
    # Each side moves in by the width of the frame, and the new corners are where the moved sides cross.
    ends = np.roll(outer, -1, 0)
    way = (ends - outer) / np.linalg.norm(ends - outer, axis=1)[:, None]
    in_ = np.column_stack((-way[:, 1], way[:, 0]))
    inner = []
    for k in range(4):
        a, b = np.column_stack((way[k - 1], -way[k])), outer[k] + in_[k] * wide - outer[k - 1] - in_[k - 1] * wide
        inner.append(outer[k - 1] + in_[k - 1] * wide + way[k - 1] * np.linalg.solve(a, b)[0])
    inner = np.array(inner)
    look = Material(1., wooden(one.get("tone", (30, 27, 26)), 5, grain=one.get("grain", 1.)), .7, 1., .8)
    parts, across = [], one.get("square", 11.)
    pick = np.random.default_rng(3)
    for k in range(4):
        points, faces, places = board((outer[k], outer[(k + 1) % 4], inner[(k + 1) % 4], inner[k]), high, low, one.get("edge", .07), .35)
        if (np.cross(*(points[faces[0, 1:]] - points[faces[0, 0]])) @ np.array((*in_[k], 0))) > 0:
            faces = faces[:, ::-1]
        parts.append(("vessel", "Bare lacquer", solid.surface(points, faces, (places / across + pick.random(2)) * SIZE), look))
    count = np.maximum((np.linalg.norm(np.diff(inner[[0, 1, 2]], axis=0), axis=1) / .24).astype(int), 4)
    u, v = np.meshgrid(np.linspace(0, 1, count[0]), np.linspace(0, 1, count[1]))
    flat = (inner[0] * ((1 - u) * (1 - v))[..., None] + inner[1] * (u * (1 - v))[..., None] + inner[2] * (u * v)[..., None] + inner[3] * ((1 - u) * v)[..., None]).reshape(-1, 2)
    index = np.arange(len(flat)).reshape(u.shape)
    p, q, s, t = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
    faces = np.concatenate((np.stack((p, q, s), -1).reshape(-1, 3), np.stack((p, s, t), -1).reshape(-1, 3)))
    points = np.column_stack((flat, np.full(len(flat), low)))
    parts.append(("vessel", "Bare lacquer", solid.surface(points, faces, (flat @ np.column_stack((way[0], in_[0])) / across) * SIZE), look))
    under = np.vstack((np.column_stack((outer, np.full(4, .02))),))
    parts.append(("vessel", "Bare lacquer", solid.surface(under, np.array(((0, 2, 1), (0, 3, 2))), np.zeros((4, 2))), look))
    fill = lambda line: cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [frame.spot(line).round().astype(np.int32)], 1) > 0
    # Paper that goes over the frame bends a little before it and never cuts through its edge.
    frame_ = cv2.dilate((fill(outer) & ~fill(inner)).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(.3 / frame.cm) + 1,) * 2)) > 0
    stands = np.where(frame_, high, np.where(fill(inner), low, 0.))
    return parts, np.full((SIZE, SIZE), float(low)), stands, float(low)
