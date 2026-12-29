"""Small parts beside a round vessel: loop handles, and a tray that it stands on.

Their outlines are traced on the photograph, in the pixels of a picture 1600 wide, and they wear
it. How thick a handle is and how high it reaches cannot be seen from above, so dishes.json says so.
"""
import cv2
import numpy as np

import mend
import skin
import solid
from model import Material, signed

SIZE = skin.SIZE
ROUND, SQUARE = 20, .8


class Around:
    """The wider picture that holds the extras, and its places on the table."""

    def __init__(self, plan, seen):
        self.x, self.y, self.r = plan["circle"]
        self.far = mend.reach(plan)
        self.cm = plan["radius"] / self.r
        self.photo = cv2.imread(str(seen / "around.png"))

    def place(self, spots):
        """From the photograph, in pixels, to the table, in centimetres."""
        spots = np.asarray(spots, float)
        return np.stack(((spots[..., 0] - self.x) * self.cm, (self.y - spots[..., 1]) * self.cm), -1)

    def spot(self, places):
        """From the table to the wider picture, in its pixels."""
        half = self.r * self.cm * self.far
        places = np.asarray(places, float)
        return np.stack((1 + places[..., 0] / half, 1 - places[..., 1] / half), -1) * SIZE / 2

    def worn(self, areas, under=1.02):
        """The picture inside these areas, carried on past their edges so no table shows on a side."""
        known = np.zeros((SIZE, SIZE), np.uint8)
        for area in areas:
            cv2.fillPoly(known, [self.spot(area).round().astype(np.int32)], 1)
        known = cv2.erode(known, np.ones((5, 5))) > 0
        # What lies nearer than the rim belongs to the vessel.
        known &= np.hypot(*(np.mgrid[:SIZE, :SIZE] - SIZE / 2)) * self.far * 2 / SIZE >= under
        seen = self.photo.astype(float)
        plain = np.median(seen[known], axis=0)
        return np.dstack([np.where(solid.spread(known.astype(float), known, 24) > 0,
                                   solid.spread(seen[..., i], known, 24), plain[i]) for i in range(3)])


def even(line, count):
    """A smooth line through the traced points, in equal steps."""
    line = solid.rounded(line - line.min(0), 8) + line.min(0)
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
    at = np.linspace(0, walk[-1], count)
    return np.stack([np.interp(at, walk, line[:, i]) for i in (0, 1)], -1)


def looks(around, picture, rough, fine):
    """What a part wears: its picture with even light, its small relief and its shine."""
    light = skin.level(picture)
    bumps = skin.grain(np.zeros((SIZE, SIZE)), picture, 0, fine)
    gleam = skin.shine(cv2.resize(rough + .16 * (light - .4), (SIZE // 2, SIZE // 2), interpolation=cv2.INTER_AREA))
    return skin.crisp(picture)[..., ::-1], bumps, gleam


def hammered(glaze, across=7):
    """Beaten metal on a square that repeats without a seam: shallow dents, each worn at its edge."""
    size = len(glaze)
    row, column = np.mgrid[:size, :size]
    chance = np.random.default_rng(7)
    step = size / across
    spots = (np.stack(np.meshgrid(range(across), range(across)), -1).reshape(-1, 2) + .5) * step
    spots += chance.uniform(-.3, .3, spots.shape) * step
    gaps = [np.hypot((column - x + size / 2) % size - size / 2, (row - y + size / 2) % size - size / 2) for x, y in spots]
    first, second = np.sort(gaps, axis=0)[:2] / step
    dent = first ** 2 * 2.6
    ridge = np.clip(1 - (second - first) / .16, 0, 1)
    wide = np.pad(dent, 8, mode="wrap")
    wide = skin.smooth(wide, 1.6)
    across_, down = np.gradient(wide, axis=1)[8:-8, 8:-8], np.gradient(wide, axis=0)[8:-8, 8:-8]
    normal = np.dstack((-across_, -down, np.full_like(dent, .5)))
    bumps = normal / np.linalg.norm(normal, axis=2, keepdims=True) * 127.5 + 127.5
    own = chance.uniform(.95, 1.05, len(spots))[np.argmin(gaps, axis=0)]
    return (glaze * skin.smooth(own, .8)[..., None] * (1 + .06 * ridge[..., None])).clip(0, 255), bumps, None


def tube(middle, half, rise, thick, square=SQUARE, inward=.84):
    """A closed bar along `middle`, `half` to each side and `thick` up and down.

    Returns its corners, its faces, and the places its picture is read from: a little inside its
    edge, where a photograph has a dark line."""
    a = np.linspace(0, 2 * np.pi, ROUND, endpoint=False)
    across, up = signed(np.cos(a), square), signed(np.sin(a), square)
    wide = half[:, None] * across[None, :, None]
    points = np.dstack((middle[:, None] + wide, rise[:, None] + thick[:, None] * up)).reshape(-1, 3)
    places = (middle[:, None] + wide * inward).reshape(-1, 2)
    index = np.arange(len(points)).reshape(-1, ROUND)
    p, q, s, t = index[:-1], index[1:], np.roll(index, -1, 1)[1:], np.roll(index, -1, 1)[:-1]
    faces = np.concatenate((np.stack((p, q, s), -1).reshape(-1, 3), np.stack((p, s, t), -1).reshape(-1, 3)))
    # Which way the line was traced decides which side of a face is out.
    facing = solid.normals(points, faces)
    core = np.repeat(np.column_stack((middle, rise)), ROUND, 0)
    return points, faces if ((points - core) * facing).sum() > 0 else faces[:, ::-1], places


def rooted(points, count, wall):
    """Lets both ends of a handle grow out of the wall as cast iron does: wider toward it, and ending inside it.

    `wall` are the radius and the height of the middle of the vessel's wall, from the foot up."""
    ring = points.reshape(count, -1, 3)
    core = ring.mean(1, keepdims=True)
    share = np.minimum(np.arange(count), np.arange(count)[::-1]) / count
    grown = 1 + .55 * np.clip(1 - share / .16, 0, 1) ** 2
    ring[:] = core + (ring - core) * grown[:, None, None]
    # The last rings go to the middle of the wall at their own height, and no ring comes out within.
    near = np.clip(1 - share / .07, 0, 1)[:, None]
    # Its widened end stays under the lip.
    high = ring[..., 2]
    ring[..., 2] = high + (np.minimum(high, wall[-1][1] - .14) - high) * np.minimum(near * 1.6, 1)
    far = np.linalg.norm(ring[..., :2], axis=2)
    core = np.interp(ring[..., 2], *np.array(wall, float).T[::-1]) / np.maximum(far, 1e-6)
    ring[..., :2] *= np.maximum(1 + (core - 1) * near, core)[..., None]


def handle(one, around, high):
    """A loop between its two traced edges, thick as `tall`, from the wall outward."""
    outer, inner = (even(around.place(one[side]), 72) for side in ("outer", "inner"))
    middle = (outer + inner) / 2
    away = np.linalg.norm(middle, axis=1)
    out = (away - away.min()) / np.ptp(away)
    rise = high - one.get("drop", .4) + one.get("lift", 0) * out
    points, faces, places = tube(middle, (outer - inner) / 2, rise, one["tall"] / 2 * (1 + .25 * (1 - out) ** 2))
    # Both ends stop inside the wall and never come out within.
    if "root" in one:
        rooted(points, len(middle), one["root"])
        # It is one casting with the vessel, so it wears the same skin, laid round it as round a bar.
        walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(middle, axis=0), axis=1)))
        wide = np.linalg.norm(outer - inner, axis=1).mean() + one["tall"]
        round_ = np.abs(np.linspace(-1, 1, ROUND, endpoint=False)) * wide
        return solid.surface(points, faces, np.stack(np.meshgrid(walk, round_, indexing="ij"), -1).reshape(-1, 2) / 3.2 * SIZE)
    far = np.linalg.norm(points[:, :2], axis=1)
    points[:, :2] *= np.maximum(1, around.r * around.cm * .978 / np.maximum(far, 1e-6))[:, None]
    return solid.surface(points, faces, around.spot(places))


def stick(one, circle, frame, level):
    """A thin straight thing that lies over the food, such as a sliver of ginger."""
    a, b = frame.place(mend.onto([end[:2] for end in one["ends"]], circle, SIZE))
    low, high = (level + end[2] - one["thick"] / 2 for end in one["ends"])
    # The ends close in the last hair of its length, so they are cut and not pointed.
    share = np.array((0, 0, .006, .02, .15, .3, .5, .7, .85, .98, .994, 1, 1))
    size = np.array((0, .84, .96, 1, 1, 1, 1, 1, 1, 1, .96, .84, 0))
    side = (b - a)[::-1] * (-1, 1) / np.linalg.norm(b - a) * one["wide"] * frame.cm * SIZE / circle[2] / 2.08 / 2
    points, faces, places = tube(a + np.outer(share, b - a), np.outer(size, side), low + (high - low) * share,
                                 size * one["thick"] / 2, .5, .7)
    # The very ends of a picture show what lies beyond them.
    middle = (a + b) / 2
    return points, faces, frame.spot(middle + (places - middle) * .97)


def ringed(line, count=288):
    """Where rays from the middle meet a traced outline, with its corners a little rounded."""
    line = np.vstack((line, line[:1]))
    steps = np.vstack([np.linspace(a, b, 60, endpoint=False) for a, b in zip(line, line[1:])])
    turn = np.arctan2(steps[:, 1], steps[:, 0])
    order = np.argsort(turn)
    a = np.linspace(-np.pi, np.pi, count, endpoint=False)
    far = np.interp(a, turn[order], np.hypot(*steps[order].T), period=2 * np.pi)
    far = cv2.GaussianBlur(np.tile(far, 3).reshape(-1, 1), (1, 0), 0, sigmaY=1.6)[count:2 * count, 0]
    return np.column_stack((np.cos(a), np.sin(a))) * far[:, None]


def tray(one, around):
    """A shallow wooden tray: a floor, and a raised edge between its two traced outlines."""
    outer, inner = ringed(around.place(one["outer"])), ringed(around.place(one["inner"]))
    high, floor = one["tall"], one["floor"]
    # Each ring: from the outer edge (0) to the inner one (1) and on to the middle (2); its height;
    # and where on the edge it reads its picture, as the sides themselves cannot be seen.
    soft = .09
    side = [(.16, 0, .6), (.05, .05, .55), (.02, .15, .5), (0, high * .5, .3), (0, high - .2, .16)]
    edge = [(.03, high - .06, .14), (.12, high, .16), (.5, high + .01, .5), (.88, high, .84),
            (.98, high - soft, .86), (1.02, high * .7, .7), (1.05, floor + soft, 1.03), (1.09, floor, 1.09),
            (1.3, floor, 1.3), (1.6, floor, 1.6)]
    rings = [(1.5, 0, 1.3), *side, *edge]
    def at(share):
        return outer + (inner - outer) * share if share <= 1 else inner * (2 - share)
    count = len(outer)
    points = np.vstack([np.column_stack((at(s), np.full(count, z))) for s, z, _ in rings] + [np.array(((0, 0, floor), (0, 0, 0)))])
    spots = around.spot(np.vstack([at(p) for _, _, p in rings] + [np.zeros((2, 2))]))
    index = np.arange(count * len(rings)).reshape(-1, count)
    p, q, s, t = index[:-1], np.roll(index, -1, 1)[:-1], np.roll(index, -1, 1)[1:], index[1:]
    faces = [np.stack((p, q, s), -1).reshape(-1, 3), np.stack((p, s, t), -1).reshape(-1, 3)]
    middle, under = index.size, index.size + 1
    faces += [np.column_stack((index[-1], np.roll(index[-1], -1), np.full(count, middle))),
              np.column_stack((np.roll(index[0], -1), index[0], np.full(count, under)))]
    return solid.surface(points, np.vstack(faces), spots)


def leaning(mask, by):
    """How high the top of a slice stands that leans on the next one, going round against the clock.

    Its flat side lies on the plate and it rises straight to its round side. A picture from above
    shows how wide that slope is but not how high, so `by` says it."""
    y, x = np.nonzero(mask)
    spots = np.stack((x, y), -1).astype(float)
    middle = spots.mean(0)
    _, axes = np.linalg.eigh(np.cov((spots - middle).T))
    up = axes[:, 0]
    out = middle - SIZE / 2
    up = up if up @ (out[1], -out[0]) > 0 else -up
    low, high = np.percentile((spots - middle) @ up, (3, 99))
    row, column = np.mgrid[:SIZE, :SIZE]
    share = ((column - middle[0]) * up[0] + (row - middle[1]) * up[1] - low) / (high - low)
    return .1 + by * share.clip(-.1, 1.05)


def add(plan, seen, high, parts):
    """Puts the extras of a dish beside its other parts. `high` is where the rim of its vessel is."""
    extras, around = plan["extras"], Around(plan, seen)
    if "tray" in extras:
        one = extras["tray"]
        for _, _, surface, _ in parts:
            surface.pos[:, 2] += one["floor"]
        edge = [around.place(np.array(one[side])) for side in ("outer", "inner")]
        picture = around.worn(edge[:1], under=0)
        look = Material(1., looks(around, picture, one.get("rough", .5), .5), 1., 1., .7)
        parts.append(("vessel_tray", "Oiled tray", tray(one, around), look))
    handles = extras.get("handles", [])
    if handles:
        loops = [around.place(np.vstack((one["outer"], one["inner"][::-1]))) for one in handles]
        picture = around.worn(loops)
        look = Material(1., looks(around, picture, extras.get("rough", .42), extras.get("fine", .8)), 1., 1., .7)
        for one in handles:
            if one.get("join"):
                import vessel
                inside, outside, _ = vessel.section(plan["vessel"], plan["radius"], plan["food"], plan.get("lip"), plan.get("bank"))
                falls = np.append(True, np.diff(np.minimum.accumulate(outside[:, 1])) < -1e-6)
                outer = outside[falls][::-1]
                inside = inside[:np.argmax(inside[:, 1]) + 1]
                middle = (outer[:, 0] + np.interp(outer[:, 1], inside[:, 1], inside[:, 0])) / 2
                one = one | {"root": np.column_stack((middle, outer[:, 1]))}
                skin_ = next(own for _, name, _, own in parts if name == "Glazed outside")
                parts.append(("vessel_handles", "Glazed outside", handle(one, around, high), skin_))
                continue
            parts.append(("vessel_handles", "Glazed handle", handle(one, around, high), look))
