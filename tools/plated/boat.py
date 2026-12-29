"""A boat of thin wood: one sheet, cut at its ends and folded so that they point.

Its middle band is the floor and runs up at both ends. Two curved sides stand against that band and
end in ears that show behind it. Lines are read off the photograph (marks.json); heights come from
the picture of the same boat on a table.
"""
import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt

import solid
from model import Surface, unit

SIZE = solid.SIZE
THICK = .1
SIDE, EAR, END = 2.3, 3.7, 2.75     # how high the sides, their ears and the ends of the band stand
STEEP = 3.0                         # how far before its end the band begins to rise


def sheet(grid, spots, under, thick=THICK):
    """A thin closed solid from rows of places. It wears `spots` on the side it faces and `under` on the other."""
    rows, columns = grid.shape[:2]
    across, down = np.gradient(grid, axis=1), np.gradient(grid, axis=0)
    facing = unit(np.cross(down, across))
    index = np.arange(rows * columns).reshape(rows, columns)
    a, b, c, d = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
    top = np.concatenate((np.stack((a, b, c), -1).reshape(-1, 3), np.stack((a, c, d), -1).reshape(-1, 3)))
    rim = np.concatenate((index[0], index[1:, -1], index[-1, -2::-1], index[-2:0:-1, 0]))
    count = rows * columns
    flat, other = grid.reshape(-1, 3), (grid - facing * thick).reshape(-1, 3)
    ring, ring2 = flat[rim], other[rim]
    turn = np.roll(np.arange(len(rim)), -1)
    first, second = 2 * count, 2 * count + len(rim)
    here = np.arange(len(rim))
    side = np.concatenate((np.stack((first + here, second + here, second + turn), -1),
                           np.stack((first + here, second + turn, first + turn), -1)))
    # The cut edge is a hair of the same wood.
    edge = spots.reshape(-1, 2)[rim]
    away = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    out = unit(np.cross(away, facing.reshape(-1, 3)[rim]))
    points = np.vstack((flat, other, ring, ring2))
    normals = np.vstack((facing.reshape(-1, 3), -facing.reshape(-1, 3), out, out))
    faces = np.concatenate((top, top[:, ::-1] + count, side))
    x, y, w = points[faces].transpose(1, 0, 2)
    flip = (np.cross(y - x, w - x) * normals[faces].sum(1)).sum(1) < 0
    faces[flip] = faces[flip][:, ::-1]
    keep = np.linalg.norm(np.cross(y - x, w - x), axis=1) > 1e-9
    return (points, normals, np.vstack((spots.reshape(-1, 2), under.reshape(-1, 2), edge, edge)), faces[keep], count)


def through(line):
    """A line of the boat as places by how far along it is, from 0 at the far end to 1 at the near one.

    Bent wood has no kinks, so one long curve is laid through all that was read."""
    way = (line[0, 1] - line[:, 1]) / (line[0, 1] - line[-1, 1])
    weight = np.where((way < .01) | (way > .99), 6, 1)
    curve = np.polynomial.Polynomial.fit(way, line[:, 0], 5, w=weight)
    return lambda t: np.stack((curve(t), line[0, 1] + (line[-1, 1] - line[0, 1]) * np.asarray(t)), -1)


class Boat:
    def __init__(self, marks, frame, place):
        lines = {key: frame.place(place(value)) for key, value in marks.items() if key != "ends"}
        self.rims = [through(lines["left"]), through(lines["right"])]
        self.floors = [through(lines["floor_left"]), through(lines["floor_right"])]
        self.far, self.near = (frame.place(place(end)) for end in marks["ends"])
        self.top, self.low = self.far[0, 1], self.near[0, 1]

    def band(self, y):
        """How high the band stands at a place along the boat."""
        left = np.minimum(self.top - y, y - self.low)
        rise = np.clip(1 - left / STEEP, 0, 1.2)
        # It bends at the last ball and is straight beyond it.
        bend = .22
        return THICK + END * np.where(rise < bend, rise ** 2 / (2 * bend), rise - bend / 2) / (1 - bend / 2)

    def side(self, which, rows=64, columns=12):
        """One side as rows along the boat and columns from the fold up to the rim."""
        t, v = np.linspace(0, 1, rows), np.linspace(0, 1, columns)
        rim, fold = self.rims[which](t), self.floors[which](t)
        inwards = 1 if which == 0 else -1
        ends = np.minimum(t, 1 - t)
        low = self.band(fold[:, 1])
        # Under the band the sheet runs on, close below it, and it comes up beside its edge.
        low -= THICK * (1.15 + .8 * np.clip((low - THICK) / END, 0, 1))
        under = fold.copy()
        under[:, 0] += inwards * (.12 + .7 * np.clip(1 - ends / .1, 0, 1) ** 2)
        fold[:, 0] -= inwards * .02
        high = SIDE + (EAR - SIDE) * np.abs(2 * t - 1) ** 2.4
        hidden, foot, head = np.column_stack((under, low)), np.column_stack((fold, low)), np.column_stack((rim, high))
        grid = foot[:, None] + (head - foot)[:, None] * v[None, :, None]
        # Bent wood swells a little between its fold and its rim.
        belly = np.sin(np.pi * v)[None] * np.minimum(1, ends * 8)[:, None] * .16
        grid[..., 0] -= inwards * belly
        grid[..., 2] -= belly * .8
        grid = np.concatenate((hidden[:, None], grid), 1)
        return grid if which else grid[:, ::-1]

    def floor(self, rows=72, columns=14):
        t, u = np.linspace(0, 1, rows), np.linspace(0, 1, columns)
        left, right = self.floors[0](t), self.floors[1](t)
        grid = left[:, None] + (right - left)[:, None] * u[None, :, None]
        # Its two ends are cut round.
        for end, near in ((self.far, 1 - t / .05), (self.near, 1 - (1 - t) / .05)):
            x = end[0, 0] + (end[-1, 0] - end[0, 0]) * u
            bow = PchipInterpolator(end[:, 0], end[:, 1])(x) - end[0, 1]
            grid[..., 1] += np.clip(near, 0, 1)[:, None] * bow
        return np.dstack((grid, self.band(grid[..., 1])))

    def inside(self, frame):
        """All of the crop that is boat."""
        t = np.linspace(0, 1, 90)
        drawn = np.zeros((SIZE, SIZE), np.uint8)
        cv2.fillPoly(drawn, [frame.spot(np.vstack((self.rims[0](t), self.rims[1](t)[::-1]))).round().astype(np.int32)], 1)
        return drawn > 0

    def ground(self, frame):
        """How high the inside stands, everywhere on the crop."""
        y, x = np.mgrid[:SIZE, :SIZE]
        here = frame.place(np.stack((x, y), -1).astype(float))
        way = ((self.top - here[..., 1]) / (self.top - self.low)).clip(0, 1)
        high = self.band(here[..., 1])
        for which, sign in ((0, 1), (1, -1)):
            fold, rim = self.floors[which](way)[..., 0], self.rims[which](way)[..., 0]
            up = SIDE + (EAR - SIDE) * np.abs(2 * way - 1) ** 2.4
            share = ((fold - here[..., 0]) * sign / np.maximum(np.abs(rim - fold), .05)).clip(0, 1)
            high = np.maximum(high, share * up)
        return high


def only(photo, marks, place):
    """The photograph with the table beyond the boat covered by the wood nearest to it."""
    ring = np.vstack((marks["left"], marks["ends"][1], marks["right"][::-1], marks["ends"][0][::-1]))
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    cv2.fillPoly(drawn, [place(ring).round().astype(np.int32)], 1)
    drawn = cv2.erode(drawn, np.ones((9, 9)))
    near = distance_transform_edt(drawn == 0, return_distances=False, return_indices=True)
    return photo[near[0], near[1]]


def middle(boat):
    """The place half-way between the two folds, at the middle of the boat."""
    return (boat.floors[0](.5) + boat.floors[1](.5)) / 2


def grain(photo, frame, boat):
    """The wood by itself: the strip along each rim where nothing lies on it, evened out and mirrored to repeat."""
    long, wide = 900, 27
    t = np.linspace(.2, .8, long)
    strips, tones = [], []
    for rim, inwards in zip(boat.rims, (1, -1)):
        edge = frame.spot(rim(t))
        x = edge[:, None, 0] + inwards * (5 + np.arange(wide)[None])
        y = np.repeat(edge[:, None, 1], wide, 1)
        strip = cv2.remap(photo, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC).astype(float)
        even = np.stack([cv2.GaussianBlur(strip[..., i], (0, 0), sigmaX=9, sigmaY=60) for i in range(3)], -1)
        tones.append(even.reshape(-1, 3))
        strips.append((strip / even).clip(.88, 1.07))     # no table beyond the rim, no shadow of a ball
    tone = np.median(np.vstack(tones), axis=0) * (1.2, 1.17, 1.15)        # turned to the light, not to the dish
    strip = np.hstack([one for strip in strips for one in (strip, strip[:, ::-1])])
    strip = np.vstack((strip, strip[::-1])) * tone
    return cv2.resize(strip.clip(0, 255), (256, 1024), interpolation=cv2.INTER_CUBIC).clip(0, 255)


def build(boat, frame, size=(2.5, 27.)):
    """The three pieces of the boat, inside (wearing the photograph) and outside (wearing bare wood) apart."""
    inside, outside = [], []
    for grid in (boat.floor(), boat.side(0), boat.side(1)):
        walk = np.linalg.norm(np.diff(grid, axis=1, prepend=grid[:, :1]), axis=2).cumsum(1)
        bare = np.stack((walk / size[0], (grid[..., 1] - boat.low) / size[1]), -1) * SIZE
        points, normals, spots, faces, count = sheet(grid, frame.spot(grid[..., :2]), bare)
        if (normals[:count, 2].mean()) < 0:
            raise ValueError("The boat is inside out")
        back = (faces >= count).all(1) & (faces < 2 * count).all(1)
        for found, mine in ((inside, ~back), (outside, back)):
            used, corner = np.unique(faces[mine], return_inverse=True)
            found.append(Surface(points[used], normals[used], np.full((len(used), 3), 255.), spots[used] / SIZE,
                                 corner.reshape(-1, 3)))
    return inside, outside
