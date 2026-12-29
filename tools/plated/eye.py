"""The camera that took an overhead photograph.

What stands high is nearer to it, so it is seen a little larger and further out than what lies on
the table. With the camera's height known, every place on a model finds its own spot in the picture,
and a picture's spot its place, whatever the height. Centimetres, with the middle of the dish at 0.
"""
import cv2
import numpy as np

import oval
import solid

SIZE = solid.SIZE
WIDE = 1600     # Marks are read off a photograph this wide


def circled(circle, more=0, count=96):
    """A circle in the photograph, as marks. `more` makes it larger."""
    a = np.linspace(0, 2 * np.pi, count, endpoint=False)
    return np.column_stack((circle[0] + (circle[2] + more) * np.cos(a), circle[1] + (circle[2] + more) * np.sin(a)))


class Eye:
    def __init__(self, circle, radius, far, level, middle=(WIDE / 2, WIDE / 2)):
        """`far`: how high the camera is over `level`, the height at which `circle` was measured."""
        self.origin = np.array(circle[:2], float)
        self.cm, self.far, self.level = radius / circle[2], far, level
        self.middle = np.array(middle, float)

    def mark(self, points):
        """Where places (x, y, z) lie in the photograph, in the pixels that marks are read in."""
        points = np.asarray(points, float)
        flat = self.origin + points[..., :2] * (1, -1) / self.cm
        near = self.far / (self.far - (points[..., 2] - self.level))
        return self.middle + (flat - self.middle) * near[..., None]

    def place(self, marks, z):
        """The place at height `z` that is seen at these marks."""
        near = self.far / (self.far - (np.asarray(z, float) - self.level))
        flat = self.middle + (np.asarray(marks, float) - self.middle) / near[..., None]
        return (flat - self.origin) * (1, -1) * self.cm


class View:
    """One square cut from the photograph, for a part that wears its own picture."""

    def __init__(self, eye, circle):
        self.eye, self.circle = eye, circle

    def cut(self, photo):
        """The square itself. `photo` may be of any size."""
        own = photo.shape[1] / WIDE
        k = SIZE / (2 * self.circle[2] * solid.SPARE)
        move = np.array([[k / own, 0, SIZE / 2 - self.circle[0] * k], [0, k / own, SIZE / 2 - self.circle[1] * k]])
        return cv2.warpAffine(photo, move, (SIZE, SIZE), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

    def crop(self, marks):
        return oval.crop_spots(marks, self.circle)

    def spots(self, points):
        return self.crop(self.eye.mark(points))

    def drawn(self, line):
        """What lies within a marked line, on the square."""
        field = np.zeros((SIZE, SIZE), np.uint8)
        cv2.fillPoly(field, [self.crop(line).round().astype(np.int32)], 1)
        return field > 0
