"""Food that stands up: a top seen from above, and a wall round it that a close picture shows.

Both parts share the line where they meet, and the light runs on over it.
"""
import cv2
import numpy as np
from scipy.spatial import cKDTree

from model import Surface, unit
import laid
import solid

SIZE = solid.SIZE


def reaching(edge, frame):
    """How far each spot of a frame lies inside a closed line, in centimetres."""
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    cv2.fillPoly(drawn, [(frame.spot(edge) * 16).round().astype(np.int32)], 1, shift=4)
    return cv2.distanceTransform(drawn, cv2.DIST_L2, 5) * frame.cm


def top(edge, frame, gap, height):
    """The filled line as a surface. `height` gives how high each place is. The edge comes first."""
    flat, faces = solid.filled(edge, frame, gap)[:2]
    return np.column_stack((flat, height(flat))), faces


def around(line, axis=0, reach=5.):
    """Smooths what goes round a closed line."""
    line = np.asarray(line, float)
    many = np.concatenate((line,) * 3)
    many = many.reshape(len(many), -1)
    many = cv2.GaussianBlur(many, (1, 0), 0, sigmaY=reach)
    return many[len(line):2 * len(line)].reshape(line.shape)


def core(edge, frame, open_, shrink):
    """The body without its thin tips, a little smaller, and which place of it belongs to each edge place."""
    drawn = (reaching(edge, frame) > open_).astype(np.uint8)
    out = cv2.distanceTransform(1 - drawn, cv2.DIST_L2, 5) * frame.cm < open_ - shrink
    line = solid.outline(out, frame, .04)
    near = cKDTree(line).query(edge)[1]
    return around(line[near], reach=4)


def wall(rows, spots):
    """The skin over rows of places that each run round the food, from the edge down, closed underneath.

    `spots` are the places in its picture for every row, one more in each than there are places."""
    rows = np.stack([np.vstack((row, row[:1])) for row in rows])
    count = rows.shape[1]
    index = np.arange(rows.shape[0] * count).reshape(-1, count)
    p, q, s, t = index[:-1, :-1], index[1:, :-1], index[1:, 1:], index[:-1, 1:]
    faces = [np.stack((p, q, s), -1).reshape(-1, 3), np.stack((p, s, t), -1).reshape(-1, 3)]
    points = np.vstack((rows.reshape(-1, 3), rows[-1].mean(0)))
    faces.append(np.column_stack((index[-1, 1:], index[-1, :-1], np.full(count - 1, index.size))))
    spots = np.vstack((np.asarray(spots).reshape(-1, 2), np.asarray(spots)[-1].mean(0)))
    return points, np.vstack(faces), spots


def joined(*parts):
    """Surfaces with shared light. Each part is (points, faces, spots on its picture, 0 to 1)."""
    points = np.vstack([one[0] for one in parts])
    starts = np.cumsum([0] + [len(one[0]) for one in parts])
    faces = np.vstack([one[1] + at for one, at in zip(parts, starts)])
    same = np.unique(points.round(5), axis=0, return_inverse=True)[1].ravel()
    a, b, c = points[faces].transpose(1, 0, 2)
    weight = np.cross(b - a, c - a)
    total = np.zeros((same.max() + 1, 3))
    for column in faces.T:
        np.add.at(total, same[column], weight)
    facing = unit(total)[same]
    facing[np.linalg.norm(facing, axis=1) < .5] = (0, 0, 1)
    found = []
    for (own, corners, spots), at in zip(parts, starts):
        x, y, z = own[corners].transpose(1, 0, 2)
        keep = np.linalg.norm(np.cross(y - x, z - x), axis=1) > 1e-9
        found.append(Surface(own, facing[at:at + len(own)], np.full((len(own), 3), 255.), spots, corners[keep]))
    return found


def wound(count, rows, turns, start=0.):
    """Places on a strip that is wound `turns` times round the food. `rows` says how far down, 0 to 1."""
    along = np.linspace(0, turns, count + 1) + start
    return np.stack([np.column_stack((along, np.broadcast_to(np.append(down, down[:1]) if np.ndim(down) else down,
                                                             count + 1))) for down in rows])


def drawn_in(flat, edge, away, frame, by):
    """The same places, but those near the edge moved a little inwards.

    The last hair of a food in a photograph is its shadow and what lies behind it, so its rim reads
    the picture from further in."""
    deep = solid.read(away, frame.spot(flat))
    near = cKDTree(edge).query(flat)[1]
    return flat - out(edge)[near] * (by * np.clip(1 - deep / (3 * by), 0, 1))[:, None]


def out(edge, steps=10):
    return laid.outward(edge, steps)


def strip_at(field, spots):
    """Reads a strip that repeats sideways at places given 0 to 1."""
    high, wide = field.shape[:2]
    x = np.mod(spots[..., 0], 1) * wide - .5
    y = spots[..., 1].clip(0, 1) * (high - 1)
    double = np.hstack((field, field[:, :2]))
    return cv2.remap(double.astype(np.float32), np.mod(x, wide).astype(np.float32), y.astype(np.float32),
                     cv2.INTER_LINEAR)
