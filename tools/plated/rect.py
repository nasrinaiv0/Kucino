"""Straight-sided vessels: a board, a box with walls, a tray and a frame, all with softly rounded corners.

A thrown vessel (vessel.py) is known by its circle. These are known by the four corners of their
rim in the photograph, from the far left one round the way a clock turns, and by their size in
centimetres. The picture is turned so that the vessel lies straight in it, everything is built
there, and at the end the model is turned back to how the vessel lay on the table.
"""
import cv2
import numpy as np

SIZE = 1024
SPARE = 1.04


def reach(plan):
    """Half the width of the table seen in the crop, in centimetres, without the spare edge."""
    return max(plan["size"]) / 2 * plan.get("room", 1)


def crop(photo, plan):
    """The vessel from straight above, lying straight, with its rim made square again."""
    wide, deep = plan["size"]
    k = SIZE / (2 * reach(plan) * SPARE)
    x, y = wide * k / 2, deep * k / 2
    to = np.float32(((-x, -y), (x, -y), (x, y), (-x, y))) + SIZE / 2
    move = cv2.getPerspectiveTransform(np.float32(plan["rect"]), to)
    shrunk = np.linalg.norm(np.subtract(*plan["rect"][:2])) > wide * k
    return cv2.warpPerspective(photo, move, (SIZE, SIZE), flags=cv2.INTER_AREA if shrunk else cv2.INTER_CUBIC,
                               borderMode=cv2.BORDER_REFLECT)


def lean(plan):
    """How far the vessel was turned on the table, anticlockwise from above, in radians."""
    (ax, ay), (bx, by), (cx, cy), (dx, dy) = plan["rect"]
    return -np.arctan2(by - ay + cy - dy, bx - ax + cx - dx)
