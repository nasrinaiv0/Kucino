"""Chopped nuts and sesame seeds, raised one by one where the photograph shows them.

A crumb is found by its colour: light, pale and yellow on a red or brown glaze. It stands on the
food under it with a skirt that goes in, and wears its own spot of the photograph.
"""
import bpy  # noqa: F401  (mathutils comes with it)
import cv2
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SEED, NUT = (9, 65), (85, 750)    # how large they are, in pixels of the finer picture


def found(picture):
    """The outlines of the crumbs, as (line, is it a nut)."""
    tones = cv2.cvtColor(picture.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)
    light, red, yellow = cv2.split(tones)
    near = cv2.medianBlur((light * 2.55).astype(np.uint8), 51) / 2.55
    pale = (light > 58) & (yellow > 12) & (red < 22) & (yellow > red) & (light > near + 14)
    pale = cv2.morphologyEx(pale.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2)))
    crumbs = []
    for line in cv2.findContours(pale, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        area = cv2.contourArea(line)
        nut = NUT[0] <= area <= NUT[1]
        if not (nut or SEED[0] <= area <= SEED[1]):
            continue
        # A reflection on the glaze is ragged. A crumb is not.
        long, short = sorted(cv2.minAreaRect(line)[1], reverse=True)
        if area > (.84 if nut else .78) * cv2.contourArea(cv2.convexHull(line)) and long < 2.9 * short:
            crumbs.append((cv2.convexHull(line)[:, 0].astype(float), nut))
    return crumbs


def ring(line, count):
    """An outline as `count` even steps."""
    closed = np.vstack((line, line[:1]))
    walk = np.append(0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1)))
    at = np.linspace(0, walk[-1], count, endpoint=False)
    return np.stack([np.interp(at, walk, closed[:, i]) for i in (0, 1)], -1)


def raised(crumbs, points, faces, frame, finer):
    """The crumbs that lie on this body: places, faces, and where each was on the finer picture."""
    tree = BVHTree.FromPolygons(points.tolist(), faces.tolist(), all_triangles=True)
    places, tris, spots, total = [], [], [], 0
    for line, nut in crumbs:
        edge = ring(line, 9 if nut else 6)
        middle = edge.mean(0)
        flat = frame.place(np.vstack((edge, middle)) / finer)
        hits = [tree.ray_cast(Vector((*p, 50.)), Vector((0, 0, -1.))) for p in flat]
        if any(hit[0] is None for hit in hits) or hits[-1][1].z < .35:
            continue
        ground, up = np.array([hit[0] for hit in hits]), np.array(hits[-1][1])
        short = min(cv2.minAreaRect(line.astype(np.float32))[1]) / finer * frame.cm
        tall = min((.5 if nut else .62) * short, .3)
        # It lies on the few spots under it, so it bridges a crack and does not fall in.
        ground[:, 2] = np.maximum(ground[:, 2], ground[:, 2].mean() - .04)
        rows = [(1., -.07), (1., .62 * tall), (.82, tall)] if nut else [(1., -.05), (.8, tall)]
        count = len(edge)
        for share, lift in rows:
            places.append(ground[-1] + (ground[:-1] - ground[-1]) * share + up * lift)
            spots.append(middle + (edge - middle) * share * .84)
        places.append((ground[-1] + up * tall * 1.03)[None])
        spots.append(middle[None])
        for row in range(len(rows) - 1):
            a = total + row * count + np.arange(count)
            b = np.roll(a, -1)
            tris += [np.stack((a, b, b + count), -1), np.stack((a, b + count, a + count), -1)]
        a = total + (len(rows) - 1) * count + np.arange(count)
        tris.append(np.stack((a, np.roll(a, -1), np.full(count, total + len(rows) * count)), -1))
        total += len(rows) * count + 1
    if not places:
        return None
    places, tris, spots = np.vstack(places), np.vstack(tris), np.vstack(spots)
    a, b, c = places[tris].transpose(1, 0, 2)
    # Traced on a picture, where down is ahead, so the outline may run the other way.
    if np.cross(b - a, c - a)[:, 2].sum() < 0:
        tris = tris[:, ::-1]
    return places, tris, spots
