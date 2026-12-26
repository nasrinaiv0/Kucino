"""Lays separate pieces of food out so that none hides or touches another."""

import numpy as np
from scipy.spatial import ConvexHull

# How far above the table the app looks from (tools/previews.ts), in degrees.
ELEVATION = np.radians(43)


def _outline(piece):
    """The outline of a piece as the app sees it: across, and down the screen."""
    at = np.concatenate([part.points for part in piece])
    seen = np.column_stack([at[:, 0], at[:, 2] * np.sin(ELEVATION) - at[:, 1] * np.cos(ELEVATION)])
    return seen[ConvexHull(seen).vertices]


def _axes(outline):
    edge = np.roll(outline, -1, axis=0) - outline
    return np.column_stack([edge[:, 1], -edge[:, 0]]) / np.linalg.norm(edge, axis=1)[:, None]


def clearance(a, b):
    """The room between two outlines, below zero where they overlap, and the way from a to b."""
    axes = np.concatenate([_axes(a), -_axes(b)])
    room = (b @ axes.T).min(0) - (a @ axes.T).max(0)
    best = int(room.argmax())
    return room[best], axes[best]


def apart(pieces, gap=0.085):
    """Slides pieces, each a list of surfaces, over the table until all are `gap` clear."""
    outlines = [_outline(piece) for piece in pieces]
    moved = np.zeros((len(pieces), 2))
    for _ in range(2000):
        tight = 0.0
        for i in range(len(pieces)):
            for j in range(i + 1, len(pieces)):
                room, way = clearance(outlines[i] + moved[i], outlines[j] + moved[j])
                if room < gap:
                    tight = max(tight, gap - room)
                    push = way * (gap - room) * 0.51
                    moved[i] -= push
                    moved[j] += push
        if tight < 1e-3:
            break
    else:
        raise ValueError("The pieces do not fit apart")
    for piece, (across, down) in zip(pieces, moved, strict=True):
        for part in piece:
            part.points = part.points + [across, 0, down / np.sin(ELEVATION)]
