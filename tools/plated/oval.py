"""Vessels whose rim is any smooth closed line: an oval, a rounded rectangle, a plate pulled by hand.

A lathe turns a profile round a middle. Here the same profile is drawn inwards along the rim, so
the lip is as wide at the corners as on the long sides. The floor then closes on the middle.
"""
import cv2
import numpy as np
from scipy.interpolate import CubicSpline

from laid import outward
from model import unit
import solid

SIZE = solid.SIZE


def crop_spots(marks, circle):
    """Places read off the photograph (1600 wide) as places on the crop that see.py cut from it."""
    x, y, r = circle
    return (np.asarray(marks, float) - (x, y)) * SIZE / (2 * r * solid.SPARE) + SIZE / 2


def closed(points, count, smooth=0):
    """A smooth closed line through the points, as `count` evenly spaced places, anticlockwise from above."""
    ring = np.vstack((points, points[:1]))
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1)))
    line = CubicSpline(walk, ring, bc_type="periodic")(np.linspace(0, walk[-1], count * 8, endpoint=False))
    for _ in range(smooth):
        line = (np.roll(line, 1, 0) + 2 * line + np.roll(line, -1, 0)) / 4
    ring = np.vstack((line, line[:1]))
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1)))
    at = np.linspace(0, walk[-1], count, endpoint=False)
    line = np.stack([np.interp(at, walk, ring[:, i]) for i in (0, 1)], -1)
    x, y = line.T
    return line if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() > 0 else line[::-1]


class Rim:
    """The rim of a vessel, and how far inside it each place lies."""

    def __init__(self, marks, circle, frame, columns=176):
        self.frame = frame
        self.line = closed(frame.place(crop_spots(marks, circle)), columns)
        self.out = outward(self.line, 10)
        drawn = np.zeros((SIZE, SIZE), np.uint8)
        cv2.fillPoly(drawn, [frame.spot(closed(self.line, 720)).round().astype(np.int32)], 1)
        deep = cv2.distanceTransform(drawn, cv2.DIST_L2, 5)
        self.half = deep.max()              # pixels from the rim to the innermost place
        # Counted like a round vessel of that half width: 0 in the middle, `half` at the rim.
        self.away = self.half - cv2.GaussianBlur(deep, (0, 0), 2) + (drawn == 0) * 9
        self.radius = self.half * frame.cm

    def ring(self, r):
        """The rim drawn inwards until it is `r` from the middle, as a round vessel would count."""
        # The line can be drawn in only until its tightest corner is used up. Then it is made smaller.
        safe = self.radius * .55
        line = self.line - self.out * (self.radius - max(r, safe))
        middle = line.mean(0)
        return line if r >= safe else middle + (line - middle) * (r / safe)

    def turn(self, section, _, spots):
        """What solid.lathe does for a round vessel. `section` runs from the middle underneath to the top."""
        rows = []
        for r, z in np.array(section, float):
            line = self.ring(r)
            rows.append(np.column_stack((np.vstack((line, line[:1])), np.full(len(line) + 1, z))))
        return solid.turned(np.stack(rows), spots)

    def wound(self, points, across=3.2):
        """Places on a repeating square of glaze, wound along the rim."""
        round_ = np.linalg.norm(np.diff(self.line, axis=0, append=self.line[:1]), axis=1)
        walk = np.append(0, np.cumsum(round_))
        turns = max(1, round(walk[-1] / across))
        down = np.linalg.norm(np.diff(points, axis=0), axis=2).mean(1)
        down = np.append(0, np.cumsum(down)) / across
        return np.stack(np.meshgrid(walk / walk[-1] * turns, down), -1) * SIZE

    def straightened(self, photo):
        """The photograph pulled until its rim is a circle, for whatever reads a vessel ring by ring."""
        y, x = np.mgrid[:SIZE, :SIZE] - SIZE / 2
        turn = np.arctan2(-y, x) / solid.TAU % 1 * len(self.line)
        depth = (SIZE / 2 / solid.SPARE - np.hypot(x, y)) * self.half / (SIZE / 2 / solid.SPARE)
        ring = np.vstack((self.line, self.line[:1]))
        out = np.vstack((self.out, self.out[:1]))
        steps = np.arange(len(ring))
        place = np.stack([np.interp(turn, steps, ring[:, i]) for i in (0, 1)], -1)
        lean = np.stack([np.interp(turn, steps, out[:, i]) for i in (0, 1)], -1)
        spot = self.frame.spot(place - lean * (depth * self.frame.cm)[..., None]).astype(np.float32)
        return cv2.remap(photo, spot[..., 0], spot[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

    def floor(self, section):
        """How high the inside of the vessel stands over the table, everywhere on the crop."""
        r, z = np.array(section, float).T
        rises = np.append(True, np.diff(np.maximum.accumulate(r)) > 1e-6)
        return np.interp(self.away * self.frame.cm, r[rises], z[rises])

    def edge(self, reach):
        """For solid.bed: how far each place is from the middle, and the way out there."""
        y, x = cv2.Sobel(self.away, cv2.CV_64F, 0, 1, ksize=5), cv2.Sobel(self.away, cv2.CV_64F, 1, 0, ksize=5)

        def look(here):
            spots = self.frame.spot(here)
            away = solid.read(self.away, spots) * self.frame.cm
            lean = unit(np.stack((solid.read(x, spots), -solid.read(y, spots)), -1))
            return away, here + lean * (reach - away)[..., None]
        return look
