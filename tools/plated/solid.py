"""Shapes: thrown vessels, a bed of food raised from its photograph, and pieces that lie on it.

Centimetres, +Z up, +Y away, like the rest of the studio (tools/cooked/model.py). A picture is
seen straight from above, so its place on a surface is simply where the surface lies.
"""
import bpy
import cv2
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import map_coordinates

from model import Surface, unit

SIZE = 1024
SPARE = 1.04
TAU = 2 * np.pi


class Frame:
    """Between places on the crop, in pixels, and places on the table, in centimetres."""

    def __init__(self, radius):
        self.cm = radius * SPARE / (SIZE / 2)

    def place(self, spots):
        spots = np.asarray(spots, float)
        return np.stack(((spots[..., 0] - SIZE / 2) * self.cm, (SIZE / 2 - spots[..., 1]) * self.cm), -1)

    def spot(self, places):
        places = np.asarray(places, float)
        return np.stack((places[..., 0] / self.cm + SIZE / 2, SIZE / 2 - places[..., 1] / self.cm), -1)


def read(field, spots):
    spots = np.asarray(spots, float)
    return map_coordinates(np.asarray(field, float), (spots[..., 1], spots[..., 0]), order=1, mode="nearest")


def drawn(line):
    """The inside of an outline that was traced on the crop."""
    return cv2.fillPoly(np.zeros((SIZE, SIZE), np.uint8), [np.round(line).astype(np.int32)], 1) > 0


def normals(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    weight = np.cross(b - a, c - a)
    total = np.zeros_like(points)
    for column in faces.T:
        np.add.at(total, column, weight)
    return unit(total)


def surface(points, faces, spots, tone=None):
    white = np.full((len(points), 3), 255.) if tone is None else tone
    facing = normals(points, faces)
    # Thinning can leave a corner that no face with an area touches. It faces up, like the food.
    facing[np.linalg.norm(facing, axis=1) < .9999] = (0, 0, 1)
    return Surface(points, facing, white, spots / SIZE, faces)


def lighter(points, faces, most):
    """Keeps the corners that carry the shape. Blender takes out the ones that do not."""
    mesh = bpy.data.meshes.new("bed")
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    thing = bpy.data.objects.new("bed", mesh)
    bpy.context.collection.objects.link(thing)
    step = thing.modifiers.new("fewer", "DECIMATE")
    step.ratio = min(1., most / len(faces))
    step.use_collapse_triangulate = True
    done = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    spots = np.empty(len(done.vertices) * 3)
    done.vertices.foreach_get("co", spots)
    done.calc_loop_triangles()
    corners = np.empty(len(done.loop_triangles) * 3, int)
    done.loop_triangles.foreach_get("vertices", corners)
    result = spots.reshape(-1, 3).copy(), corners.reshape(-1, 3).copy()
    bpy.data.objects.remove(thing)
    bpy.data.meshes.remove(mesh)
    return result


def lathe(section, columns, spots):
    """Turns a profile of (radius, height) from the middle underneath to the middle on top."""
    r, z = np.array(section, float).T
    a = np.linspace(0, TAU, columns + 1)
    return turned(np.stack((np.outer(r, np.cos(a)), np.outer(r, np.sin(a)), np.outer(z, np.ones_like(a))), -1), spots)


def turned(points, spots):
    """The skin over rows of places. Each row runs once round and ends where it began."""
    index = np.arange(points[..., 0].size).reshape(points.shape[:2])
    p, q, s, t = index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]
    faces = np.concatenate((np.stack((p, q, s), -1).reshape(-1, 3), np.stack((p, s, t), -1).reshape(-1, 3)))
    flat = points.reshape(-1, 3)
    # The seam and both poles are one place seen from several corners, so they share a normal.
    same = np.unique(flat.round(5), axis=0, return_inverse=True)[1].ravel()
    total = np.zeros((same.max() + 1, 3))
    x, y, w = flat[faces].transpose(1, 0, 2)
    weight = np.cross(y - x, w - x)
    for column in faces.T:
        np.add.at(total, same[column], weight)
    keep = np.linalg.norm(weight, axis=1) > 1e-9
    return Surface(flat, unit(total[same]), np.full(flat.shape, 255.), spots(points).reshape(-1, 2) / SIZE,
                   faces[keep])


def bed(tall, frame, reach, most, step=1.7, edge=None):
    """The food as one raised skin, a disc of radius `reach`, or as far as `edge` lets it (oval.py)."""
    count = int(SIZE / step)
    y, x = np.mgrid[:count, :count] * step
    here = frame.place(np.stack((x, y), -1))
    away, onto = edge(here) if edge else (np.hypot(here[..., 0], here[..., 1]), None)
    far = reach + frame.cm * step * 1.5
    # The outermost corners slide onto the edge, so it is round and not a staircase.
    if edge:
        here = np.where((away > reach)[..., None], onto, here)
    else:
        share = np.where((away > reach) & (away < far), reach / np.maximum(away, 1e-6), 1)
        here = here * share[..., None]
    inside = away < far
    index = np.arange(count * count).reshape(count, count)
    a, b, c, d = (index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1])
    whole = inside[:-1, :-1] & inside[:-1, 1:] & inside[1:, 1:] & inside[1:, :-1]
    faces = np.concatenate((np.stack((a, d, c), -1)[whole], np.stack((a, c, b), -1)[whole]))
    used, faces = np.unique(faces, return_inverse=True)
    flat = here.reshape(-1, 2)[used]
    points = np.column_stack((flat, read(tall, frame.spot(flat))))
    points, faces = lighter(points, faces.reshape(-1, 3), most)
    up = normals(points, faces)[:, 2].mean()
    return points, faces if up > 0 else faces[:, ::-1]


def outline(mask, frame, gap):
    """The edge of a piece as evenly spaced places, anticlockwise from above."""
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 2.2) > .5
    lines, _ = cv2.findContours(soft.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    line = frame.place(max(lines, key=len)[:, 0].astype(float))
    for _ in range(6):
        line = (np.roll(line, 1, 0) + 2 * line + np.roll(line, -1, 0)) / 4
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(np.vstack((line, line[:1])), axis=0), axis=1)))
    count = max(12, int(walk[-1] / gap))
    at = np.linspace(0, walk[-1], count, endpoint=False)
    line = np.stack([np.interp(at, walk, np.append(line[:, i], line[0, i])) for i in (0, 1)], -1)
    x, y = line.T
    return line if (x * np.roll(y, -1) - y * np.roll(x, -1)).sum() > 0 else line[::-1]


def filled(edge, frame, gap):
    """Even places inside a closed line, and the triangles between them. The line itself comes first."""
    count = len(edge)
    low, high = edge.min(0), edge.max(0)
    rows = np.arange(low[1], high[1], gap * .87)
    spread = [np.column_stack((np.arange(low[0] + (i % 2) * gap / 2, high[0], gap), np.full(1, y).repeat(
        len(np.arange(low[0] + (i % 2) * gap / 2, high[0], gap))))) for i, y in enumerate(rows)]
    fill = np.vstack(spread)
    drawn = np.zeros((SIZE, SIZE), np.uint8)
    cv2.fillPoly(drawn, [frame.spot(edge).round().astype(np.int32)], 1)
    away = cv2.distanceTransform(drawn, cv2.DIST_L2, 5) * frame.cm
    fill = fill[read(away, frame.spot(fill)) > gap * .62]
    flat = np.vstack((edge, fill))
    ring = [(i, (i + 1) % count) for i in range(count)]
    spots, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in flat], ring, [], 1, 1e-7)
    flat = np.array(spots)[:, :2]
    faces = np.array([f for f in faces if len(f) == 3])
    x, y, z = flat[faces].transpose(1, 0, 2)
    a, b = y - x, z - x
    flip = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] < 0
    faces[flip] = faces[flip][:, ::-1]
    return flat, faces, away


def piece(mask, tall, floor, frame, thick, gap=.13, round_=.22, belly=.12, rim_in=.07, side_in=.8, side_most=.5):
    """One piece as a closed solid: the photographed top, a rounded edge, sides and an underside."""
    edge = outline(mask, frame, gap)
    count = len(edge)
    out = unit(np.column_stack((np.roll(edge, -1, 0) - np.roll(edge, 1, 0), np.zeros(count))))
    out = np.stack((out[:, 1], -out[:, 0]), -1)
    # Where the edge leans is read over a longer stretch, or its small steps would flute the side.
    for _ in range(10):
        out = unit(np.roll(out, 1, 0) + 2 * out + np.roll(out, -1, 0))
    flat, faces, away = filled(edge, frame, gap)
    top = read(tall, frame.spot(flat))
    near = np.minimum(read(away, frame.spot(flat)), round_)
    near[:count] = 0
    top = top - (round_ - np.sqrt(np.maximum(0, round_ ** 2 - (round_ - near) ** 2)))
    points = [np.column_stack((flat, top))]
    # The last hair of a piece in a photograph is its shadow, so its rim is read from further in.
    tuck = np.zeros((len(flat), 2))
    tuck[:count] = -out * rim_in
    places = [frame.spot(flat + tuck)]
    tris = [faces]
    # Down the side to whatever lies there, then a little into it. The corners that show stay in
    # the open, or the forge would find them in the dark and draw a black line round the piece.
    lower = cv2.GaussianBlur(top[:count].reshape(-1, 1), (1, 0), 0, sigmaY=2.5, borderType=cv2.BORDER_REPLICATE).ravel()
    before, total = np.arange(count), len(flat)
    for share, bulge in ((.14, .55), (.36, 1.), (.64, .92), (.97, .4), (None, -.7)):
        place = edge + out * (bulge * belly * thick)
        deep = np.clip(lower - read(floor, frame.spot(place)), .05, thick)
        drop = lower - (deep + .14 if share is None else deep * share)
        points.append(np.column_stack((place, drop)))
        places.append(frame.spot(edge - out * (rim_in + min(thick * (share or 1) * side_in, side_most))))
        now = np.arange(total, total + count)
        after, then = np.roll(before, -1), np.roll(now, -1)
        tris += [np.stack((before, now, then), -1), np.stack((before, then, after), -1)]
        before, total = now, total + count
    points.append(np.append(edge.mean(0), points[-1][:, 2].mean())[None])
    places.append(frame.spot(edge.mean(0))[None])
    tris.append(np.stack((np.roll(before, -1), before, np.full(count, total)), -1))
    return np.vstack(points), np.vstack(tris), np.vstack(places)


def rounded(section, steps=3):
    """A softer profile through the given points, without moving the middle or the foot's corners."""
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(section, axis=0), axis=1)))
    at = np.concatenate([np.linspace(a, b, steps, endpoint=False) for a, b in zip(walk, walk[1:])] + [walk[-1:]])
    return np.maximum(np.stack([PchipInterpolator(walk, section[:, i])(at) for i in (0, 1)], -1), 0)


def wrapped(points, across=3.2):
    """Places on a repeating square of glaze, `across` centimetres wide, wound round the vessel."""
    r = np.hypot(points[..., 0], points[..., 1])
    turns = max(1, round(TAU * r.max() / across))
    a = np.linspace(0, turns, points.shape[1])
    rows = points[:, 0]
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=1))) / across
    return np.stack(np.meshgrid(a, walk), -1) * SIZE


def spread(field, known, steps=14):
    """Carries the values at the edge of an area outward, so nothing falls off its rim."""
    value, share = np.where(known, field, 0.), known.astype(float)
    for _ in range(steps):
        near, weight = cv2.blur(value * share, (3, 3)), cv2.blur(share, (3, 3))
        fresh = (share == 0) & (weight > 0)
        value[fresh] = (near / np.maximum(weight, 1e-6))[fresh]
        share[fresh] = 1
    return np.where(share > 0, value, field)
