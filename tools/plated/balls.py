"""Takoyaki: round balls, each with a skin of its own, under sauce, mayonnaise, laver and bonito.

From above a ball shows its top. Its lower half wears more of the same browned skin, sewn from what
the photographs show of it (quilt.py), and the sauce runs a little further down. Mayonnaise is a
rope laid along its line in the photograph. A flake of bonito keeps its photographed outline and
stands up inside it, as it does in the picture of the dish on a table.
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

import quilt
import skin
import slices
import solid
from model import Surface, noise, unit

SIZE = solid.SIZE
TILE, HALF = SIZE // 2, 250
SEEN = 1.16                 # from the top of a ball: how far down the photograph is used, in radians
ROWS, TURNS = 46, 76
ROPE = .125
STEP = .11                  # from ring to ring of a rope
HANG = 3.2                  # how steeply mayonnaise runs down
RISE = 1.5                  # the most a flake stands up


def chart(theta):
    """Where on its round tile a place of the ball lies: true to size on top, closer together beneath."""
    top = 1.4
    return np.where(theta < top, theta * 114., top * 114. + (theta - top) * (HALF - top * 114.) / (np.pi - top))


def unchart(r):
    top = 1.4
    return np.where(r < top * 114., r / 114., top + (r - top * 114.) * (np.pi - top) / (HALF - top * 114.))


def kinds(picture):
    """What each spot shows: browned skin, mayonnaise, laver, or dark sauce."""
    hue, full, light = np.moveaxis(cv2.cvtColor(picture.clip(0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV), -1, 0).astype(int)
    b, g, r = np.moveaxis(picture.astype(int), -1, 0)
    skin_ = (hue > 9) & (hue < 25) & (light > 140) & (full > 85) & (full < 225) & (g > 88)
    cream = (g > 165) & (b > 118) & (r - b < 105) & (full < 110)
    green = (g > r + 4) & (light > 40)
    dark = (light < 120) & ~green
    return skin_, cream, green, dark


class Ball:
    def __init__(self, x, y, radius, ground):
        self.x, self.y, self.r = x, y, radius
        self.z = ground + radius * .955

    def over(self, places):
        """The height of its skin above each place, or far below where it is not."""
        d = np.hypot(places[..., 0] - self.x, places[..., 1] - self.y)
        return np.where(d < self.r, self.z + np.sqrt(np.maximum(self.r ** 2 - d ** 2, 0)), -9.)


def covered(marks, frame, place, balls):
    """Masks on the crop: bonito, ropes of mayonnaise, and the balls themselves."""
    flakes, ropes, round_ = (np.zeros((SIZE, SIZE), np.uint8) for _ in range(3))
    for line in marks["flakes"]:
        cv2.fillPoly(flakes, [place(line).round().astype(np.int32)], 1)
    for line in marks["mayo"]:
        cv2.polylines(ropes, [place(line).round().astype(np.int32)], False, 1, 11)
    for ball in balls:
        x, y = frame.spot((ball.x, ball.y))
        cv2.circle(round_, (int(round(x)), int(round(y))), int(ball.r / frame.cm) + 1, 1, -1)
    return flakes > 0, ropes > 0, round_ > 0


def skins(photo, close, bare, balls, frame, flakes, ropes):
    """Two sheets with the whole skin of four balls each, and how wet with sauce every spot of them is.

    `bare` is where the close picture shows nothing but skin."""
    y, x = np.mgrid[:TILE, :TILE] - TILE / 2
    away, turn = np.hypot(x, y), np.arctan2(y, x)
    theta = unchart(away.clip(0, HALF))
    loose = cv2.dilate(flakes.astype(np.uint8), np.ones((9, 9))) > 0
    # The ropes are built, so none may stay painted on the skin, nor the drops at their ends.
    near = cv2.dilate(ropes.astype(np.uint8), np.ones((23, 23))) & cv2.dilate(kinds(photo.astype(float))[1].astype(np.uint8), np.ones((5, 5)))
    clean = cv2.inpaint(photo, cv2.dilate(ropes.astype(np.uint8), np.ones((3, 3))) | near, 5, cv2.INPAINT_TELEA).astype(float)
    brown, _, green, dark = kinds(photo.astype(float))
    # Skin is darkest at the edge of a ball only because it turns away there.
    looks, seen = [], []
    for ball in balls:
        spot = frame.spot((ball.x, ball.y))
        share = np.sin(theta) * ball.r / frame.cm * .985 / np.maximum(away, 1e-6)
        to = (np.stack((x, y), -1) * share[..., None] + spot).astype(np.float32)
        look = lambda field: cv2.remap(field, to[..., 0], to[..., 1], cv2.INTER_LINEAR)
        others = np.min([np.hypot(*(np.moveaxis(frame.place(to), -1, 0) - np.array((o.x, o.y))[:, None, None])) - o.r
                         for o in balls if o is not ball], axis=0)
        looks.append((look(clean), look((brown & ~cv2.dilate(ropes.astype(np.uint8), np.ones((7, 7))).astype(bool)).astype(np.float32)) > .6))
        seen.append((theta < SEEN) & (look(loose.astype(np.float32)) < .05) & (others > -.03))
    steps = np.linspace(.35, SEEN, 14)
    lights = [np.median(np.concatenate([skin.level(l[0])[l[1] & s & (np.abs(theta - at) < .06)] for l, s in zip(looks, seen)]))
              for at in steps]
    gain = np.interp(theta, steps, skin.smooth(np.clip(np.median(lights[2:8]) / np.array(lights), .9, 1.5)[:, None], 1.2).ravel())
    # What to sew more skin from: the bare edges of the balls here, and the same skin in the close picture.
    sources = [((l[0] * gain[..., None]), cv2.morphologyEx((l[1] & s & (theta > .5)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3))) > 0)
               for l, s in zip(looks, seen)]
    like = np.concatenate([p[m] for p, m in sources])
    sources.append((quilt.matched(close, bare, like), bare))
    # The same skin turned and mirrored gives four times as many patches.
    sources += [(turn_(p), turn_(m)) for p, m in sources[-1:] for turn_ in (np.fliplr, np.flipud, np.rot90)]
    sheet = quilt.sew(sources, 560, 1500, patch=38, lap=13, seed=4, tries=160)
    sauce = np.median(photo[dark & ~loose & ~ropes].astype(float), axis=0) * (1.25, 1.35, 1.7)
    tiles = []
    for n, (ball, (top, _), known) in enumerate(zip(balls, looks, seen)):
        own = belt(sheet, theta, turn, n)
        wet = np.clip((108 - top[..., 1]) / 34, 0, 1) * (theta < SEEN)
        # Where flakes hid the ball, its other half stands in, seen in a mirror.
        top, wet = top * gain[..., None], skin.smooth(wet, 2)
        shares = skin.smooth(cv2.erode(known.astype(np.uint8), np.ones((5, 5))).astype(float), 2.2)
        found, sure = top, shares
        for flip in (1, 0, -1):
            other, there = cv2.flip(top, flip), cv2.flip(shares, flip)
            take = np.clip(there - sure, 0, 1)
            found = found * (1 - take[..., None]) + other * take[..., None]
            wet = wet * (1 - take) + cv2.flip(wet, flip) * take
            sure = np.maximum(sure, there)
        # Below what can be seen the sauce runs on in tongues, and then there is only skin.
        ring = np.arange(720) / 720 * solid.TAU
        x_, y_ = TILE / 2 + chart(np.array(SEEN * .93)) * np.cos(ring), TILE / 2 + chart(np.array(SEEN * .93)) * np.sin(ring)
        run = cv2.remap(wet.astype(np.float32), x_.astype(np.float32), y_.astype(np.float32), cv2.INTER_LINEAR).ravel()
        run = np.tile(run, 3).reshape(-1, 1)
        run = np.clip((cv2.GaussianBlur(run, (1, 0), 0, sigmaY=7).ravel()[720:1440] - .3) / .5, 0, 1)
        long = noise(np.column_stack((np.cos(ring) * 2, np.sin(ring) * 2, np.full(720, n * 3.))), .55, n)
        long = (.1 + .75 * np.clip(long * .55 + .3, 0, 1) ** 1.5) * run
        reach = np.interp(turn % solid.TAU, ring, SEEN - .06 + long, period=solid.TAU)
        tongue = np.clip((reach - theta) / .05, 0, 1) * np.interp(turn % solid.TAU, ring, run, period=solid.TAU)
        # The skin sewn on takes up the tone of the photograph where the two meet, and loses it lower down.
        own = own * tone(found, own, theta, turn, sure > .5)[..., None]
        lower = np.where((theta < SEEN - .02)[..., None], own, own * (1 - tongue[..., None] * .86) + sauce * tongue[..., None] * .86)
        sure = np.where(theta < SEEN - .1, sure, sure * np.clip((SEEN - theta) / .1, 0, 1))
        wet = np.where(theta < SEEN - .05, wet * np.clip(sure * 2, 0, 1), np.maximum(tongue, wet * sure))
        tiles.append((found * sure[..., None] + lower * (1 - sure[..., None]), wet))
    return [tuple(np.vstack((np.hstack((a[i], b[i])), np.hstack((c[i], d[i])))) for i in (0, 1))
            for a, b, c, d in (tiles[:4], tiles[4:])]


def belt(sheet, theta, turn, n):
    """The sheet of skin laid round the lower half of a ball at its true size, so that it is not drawn out there."""
    sheet = cv2.GaussianBlur(sheet.astype(np.float32), (0, 0), .8)
    round_ = 128. * solid.TAU
    along, down = turn % solid.TAU / solid.TAU * round_ + 40 + n * 67, (theta - .7) * 128. + (n * 37) % 200
    look = lambda x: cv2.remap(sheet, (x % 1499).astype(np.float32), down.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    # Where the belt meets itself it runs over its own beginning.
    share = np.clip(1 - (turn % solid.TAU) / .3, 0, 1)[..., None]
    return look(along) * (1 - share) + look(along + round_) * share


def tone(found, own, theta, turn, sure):
    """How much darker the photographed skin is all round where it ends, fading out downwards."""
    ring = (theta > SEEN - .34) & (theta < SEEN - .06) & sure
    bins = ((turn % solid.TAU) / solid.TAU * 36).astype(int) % 36
    sums = lambda light: np.bincount(bins[ring], skin.level(light)[ring], 36) + 1e-3
    ratio = np.tile(sums(found) / sums(own), 3).reshape(-1, 1)
    ratio = cv2.GaussianBlur(ratio, (1, 0), 0, sigmaY=1.6).ravel()[36:72].clip(.5, 1.1)
    share = np.interp(turn % solid.TAU, (np.arange(36) + .5) / 36 * solid.TAU, ratio, period=solid.TAU)
    return 1 + (share - 1) * np.clip(1 - (theta - SEEN) / .8, 0, 1) ** 1.4


def shape(ball, wet, tile, seed):
    """One ball: rows of places from its foot to its crown, on its own tile of the sheet."""
    theta, turn = np.linspace(np.pi, 0, ROWS + 1), np.linspace(0, solid.TAU, TURNS + 1)
    across = np.sin(theta)[:, None, None] * np.column_stack((np.cos(turn), np.sin(turn)))[None]
    ways = np.dstack((across, np.repeat(np.cos(theta)[:, None], TURNS + 1, 1)))
    r = chart(theta)[:, None]
    spots = np.stack((tile[0] + TILE / 2 + r * np.cos(turn), tile[1] + TILE / 2 - r * np.sin(turn)), -1)
    lumps = noise(ways * ball.r + seed * 7., 1.25, seed) * .035 + noise(ways * ball.r + seed * 5., .4, seed) * .011
    radius = ball.r - .02 + lumps + .035 * solid.read(wet, spots)
    points = ways * radius[..., None]
    points[..., 2] = np.where(points[..., 2] < -.8 * ball.r, -.8 * ball.r + (points[..., 2] + .8 * ball.r) * .72, points[..., 2])
    return solid.turned(points + (ball.x, ball.y, ball.z), lambda _: spots)


def under(places, balls, ground, frame):
    """The top of whatever lies below each place."""
    return np.maximum(np.max([ball.over(places) for ball in balls], axis=0), solid.read(ground, frame.spot(places)))


def outer(found):
    a, b, c = found.pos[found.indices].transpose(1, 0, 2)
    if (np.cross(a, b) * c).sum() > 0:
        return found
    return Surface(found.pos, -found.norm, found.color, found.uv, found.indices[:, ::-1])


def laid(line, balls, ground, frame):
    """The way of one rope in space, in even steps: over the balls, hanging a little between them."""
    path = frame.place(slices.spread(line.astype(float), max(12, int(np.linalg.norm(np.diff(line, axis=0), axis=1).sum() / 2.5))))
    high = under(path, balls, ground, frame)
    step = np.linalg.norm(np.diff(path, axis=0), axis=1)
    for i in range(1, len(high)):                       # It clings to a ball, and spans the narrow gap between two.
        high[i] = max(high[i], high[i - 1] - step[i - 1] * HANG)
    for i in range(len(high) - 2, -1, -1):
        high[i] = max(high[i], high[i + 1] - step[i] * HANG)
    way = np.column_stack((path, high))
    # Even steps along the rope itself, which is steep where it runs down a ball. It is soft, so it has no corners.
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1)))
    at = np.linspace(0, walk[-1], max(8, int(walk[-1] / STEP)))
    way = np.stack([np.interp(at, walk, way[:, i]) for i in range(3)], -1)
    for _ in range(12):
        way[1:-1] = (way[:-2] + 2 * way[1:-1] + way[2:]) / 4
        way[:, 2] = np.maximum(way[:, 2], under(way[:, :2], balls, ground, frame))
    return way


def sideways(way):
    along = unit(np.gradient(way, axis=0))
    return along, unit(np.column_stack((along[:, 1], -along[:, 0])) + 1e-9)


def stretch(way, frame, photo):
    """The longest stretch of a rope that the photograph shows whole: its first step and its length."""
    _, cream, green, _ = kinds(photo.astype(float))
    seen = lambda mask, share: solid.read(cv2.blur(mask.astype(np.float32), (7, 7)), frame.spot(way[:, :2])) > share
    flat = np.linalg.norm(np.gradient(way[:, :2], axis=0), axis=1) > STEP * .6
    free = np.concatenate(((False,), seen(cream | green, .85) & seen(cream, .35) & flat, (False,))).astype(int)
    first, last = np.flatnonzero(np.diff(free) == 1), np.flatnonzero(np.diff(free) == -1)
    if not len(first):
        return 0, 0
    best = (last - first).argmax()
    return first[best], last[best] - first[best]


def ropes_of(ways, frame, photo):
    """The mayonnaise. A rope wears its own photographed stretch, to and fro where flakes hid the rest of it."""
    shown = [stretch(way, frame, photo) for way in ways]
    best = int(np.argmax([length for _, length in shown]))
    parts = []
    for n, way in enumerate(ways):
        source = n if shown[n][1] > 9 else best
        first, length = shown[source]
        steps = np.arange(len(way)) - first
        near = first + length - 1 - np.abs(steps % (2 * length - 2) - (length - 1))
        parts.append(rope(way, ways[source][near], sideways(ways[source])[1][near], frame, n))
    return parts


def rope(way, wears, across, frame, seed):
    along, side = sideways(way)
    side = np.column_stack((side, np.zeros(len(side))))
    lift = np.cross(side, along)
    lift *= np.sign(lift[:, 2:] + 1e-9)
    # It is squeezed by hand: thicker and thinner along its way, with a drop where it stops.
    ends = np.minimum(np.arange(len(way)), np.arange(len(way))[::-1]) * STEP
    hand = 1 + .16 * noise(way, .8, seed) + .25 * np.exp(-(ends / .25) ** 2)
    thick = ROPE * hand * np.sqrt(np.clip(1 - (1 - np.minimum(ends / .16, 1)) ** 2, 0, 1))
    turn = np.linspace(0, solid.TAU, 13)
    ring = np.stack((np.cos(turn), np.sin(turn)), -1)
    points = (way + lift * ROPE * .28)[:, None] + thick[:, None, None] * (side[:, None] * ring[None, :, :1] * 1.15
                                                                        + lift[:, None] * ring[None, :, 1:] * .7)
    places = wears[:, None, :2] + across[:, None] * (ring[None, :, :1] * ROPE * .8)
    return outer(solid.turned(points, lambda _: frame.spot(places)))


def torn(line, pick):
    """The outline of a flake with its corners kept and its edge a little ragged."""
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
    count = max(16, int(walk[-1] / 5.5))
    at = np.sort(np.linspace(0, walk[-1], count, endpoint=False) + pick.uniform(-1.2, 1.2, count))
    edge = np.stack([np.interp(at, walk, line[:, i], period=walk[-1]) for i in (0, 1)], -1)
    return edge + pick.normal(0, .8, edge.shape)


def flake(line, balls, ground, frame, pick, lift=0., move=None):
    """One thin shaving of bonito, standing in its own outline."""
    edge = frame.place(torn(np.vstack((line, line[:1])).astype(float), pick))
    x, y = edge.T
    if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() < 0:
        edge = edge[::-1]
    flat, faces = slices.filled(edge, .14)
    places = flat if move is None else (flat - flat.mean(0)) @ move[0].T + move[1]
    middle = places.mean(0)
    long = np.linalg.svd(places - middle, full_matrices=False)[2]
    along, across = (places - middle) @ long.T[:, 0], (places - middle) @ long.T[:, 1]
    steep = min(pick.uniform(.55, 1.5), RISE / max(np.ptp(along), .3)) * pick.choice((-1, 1))
    curl = pick.uniform(.25, .8) * pick.choice((-1, 1))
    high = along * steep + across * pick.uniform(-.5, .5) + curl * across ** 2 + pick.uniform(-.25, .35) * along ** 2
    high += .05 * noise(np.column_stack((places * 1.7, high)), .5, int(pick.integers(99)))
    high += np.percentile(under(places, balls, ground, frame) - high, 88) + .04 + lift
    top = np.column_stack((places, high))
    facing = solid.normals(top, faces)
    count, n = len(edge), len(flat)
    turn = np.roll(np.arange(count), -1)
    here = np.arange(count)
    points = np.vstack((top, top - facing * .016))
    faces = np.vstack((faces, faces[:, ::-1] + n, np.stack((here, here + n, turn + n), -1), np.stack((here, turn + n, turn), -1)))
    spots = np.tile(frame.spot(flat + (flat.mean(0) - flat) * .05), (2, 1))
    return Surface(points, np.vstack((facing, -facing)), np.full((2 * n, 3), 255.), spots / SIZE, faces)


def laver(photo, balls, ground, ropes, frame, pick, loose, count=1200):
    """Flecks of laver that lie loose on the sauce, where the photograph is green."""
    green = kinds(photo.astype(float))[2] & loose
    row, column = np.nonzero(green)
    some = pick.choice(len(row), min(count, len(row)), replace=False)
    parts = []
    ropes = cKDTree(np.vstack(ropes))
    turn = np.arange(5) / 5 * solid.TAU
    for x, y in zip(column[some], row[some]):
        middle = frame.place((x, y))
        size = pick.uniform(.035, .085) * pick.uniform(.6, 1.2, 5)
        ring = np.column_stack((np.cos(turn), np.sin(turn))) * size[:, None]
        tilt = pick.uniform(-.7, .7, 2)
        flat = np.vstack((ring, (0, 0)))
        base = under(middle + flat, balls, ground, frame)
        # It also lies on the mayonnaise.
        off = ropes.query(np.column_stack((middle + flat, base)))[0]
        base += np.sqrt(np.clip(1 - (off / ROPE / 1.1) ** 2, 0, 1)) * ROPE * .98
        high = np.maximum(base, base.max() - .1) + .035 + flat @ tilt + .02 * (np.arange(6) == 5)
        fan = np.array([(i, (i + 1) % 5, 5) for i in range(5)])
        points = np.vstack((np.column_stack((middle + flat, high)), np.column_stack((middle + flat, high - .012))))
        facing = solid.normals(points[:6], fan)
        spots = np.tile((x, y) + flat * 9, (2, 1))
        parts.append(Surface(points, np.vstack((facing, -facing)), np.full((12, 3), 255.), spots / SIZE,
                             np.vstack((fan, fan[:, ::-1] + 6))))
    return parts
