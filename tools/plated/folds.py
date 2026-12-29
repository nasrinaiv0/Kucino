"""A sheet that is turned over or whose edge lifts: meat, a leaf, fish cake, an omelette, flat bread.

A photograph from above shows only that there is a fold. How far it stands open cannot be seen from there,
so the plan says it, from the pictures taken from the side. Places are those of parts.jpg, lengths centimetres.
"""
import cv2
import numpy as np

import solid

SIZE = solid.SIZE
ZOOM = 1.6


def from_line(line, frame):
    """How far each spot of the crop lies from a drawn line, in centimetres."""
    drawn = cv2.polylines(np.ones((SIZE, SIZE), np.uint8), [np.round(np.array(line, float) / ZOOM).astype(np.int32)], False, 0, 1)
    return cv2.distanceTransform(drawn, cv2.DIST_L2, cv2.DIST_MASK_PRECISE) * frame.cm


def curled(curls, whole, frame):
    """How much higher a sheet lies where its edge lifts off what is under it."""
    total = np.zeros((SIZE, SIZE))
    for curl in curls if isinstance(curls, list) else [curls]:
        share = np.clip(1 - from_line(curl["edge"], frame) / curl.get("wide", 1.2), 0, 1)
        total += curl.get("high", .5) * share ** curl.get("bend", 1.7)
    return cv2.GaussianBlur(total.astype(np.float32), (0, 0), 2.) * (cv2.dilate(whole.astype(np.uint8), np.ones((15, 15))) > 0)


def frilled(frill, whole, frame):
    """The waves along the edge of a very thin slice, which shrinks in the heat faster than its middle does."""
    from bodies import deep, rough_at
    away = deep(whole) * frame.cm
    y, x = np.mgrid[:SIZE, :SIZE]
    places = np.concatenate((frame.place(np.stack((x, y), -1)), np.zeros((SIZE, SIZE, 1))), -1)
    wave = rough_at(places, frill.get("long", 1.4) * 1.6, frill.get("seed", 4)) * .5 + .45
    share = np.clip(1 - away / frill.get("wide", 1.1), 0, 1) ** 1.6
    lift = cv2.GaussianBlur((frill.get("high", .3) * share * np.clip(wave, 0, 1.5)).astype(np.float32), (0, 0), 1.5)
    return lift * (cv2.dilate(whole.astype(np.uint8), np.ones((15, 15))) > 0)


def sunk(fold, thick, whole, frame):
    """How far the upper leaf comes down where the lower one has ended, so that it lies on the plate again."""
    if fold.get("under", 1.) >= 1:
        return 0.
    gone = from_line(fold["edge"], frame)
    share = np.clip((gone / max(gone[whole].max(), .5) - fold["under"]) / fold.get("fall", .22), 0, 1)
    first = np.minimum(fold.get("gap", .45), thick * .8) / 2
    down = ((thick - 2 * first) / 2 + 2 * first) * share * share * (3 - 2 * share)
    return cv2.GaussianBlur(down.astype(np.float32), (0, 0), 3.)


def opened(value, one, whole, spots, z, base, thick, frame, seed):
    """Takes the room between its two leaves out of a piece, and rounds the edge where the sheet turns over.

    `edge` is that edge. From there the two leaves run apart by `gap`, and at the far side by `mouth`. Both
    sides of the fold stay open. `under` is how far the lower leaf reaches, as a share of the upper one, and
    `fall` over what share of it the upper one then comes down."""
    from bodies import rough_at
    fold = one["flap"]
    gone = from_line(fold["edge"], frame)
    most = max(gone[whole].max(), .5)
    gone = solid.read(cv2.GaussianBlur(gone.astype(np.float32), (0, 0), 1.), spots)[..., None]
    share = np.clip(gone / most, 0, 1)
    wave = rough_at(np.concatenate((frame.place(spots), np.zeros((*spots.shape[:2], 1))), -1), 2.4, seed + 40)[..., None]
    first = np.minimum(fold.get("gap", .45), thick * .8) / 2
    gap = (first + (np.minimum(fold.get("mouth", fold.get("gap", .45) * .6), thick * .8) / 2 - first) * share) * np.clip(1 + .22 * wave, .5, 1.5)
    leaf = (thick - 2 * first) / 2
    half, middle = thick / 2, base + thick / 2 + .12 * leaf * wave
    # The outside of the turn is half a circle.
    turn = np.where(gone < half, np.hypot(half - gone, z - base - half) - half, -half)
    value = np.maximum(value, turn)
    inner = leaf + first
    room = np.where(gone < inner, np.hypot(inner - gone, z - middle) - first, np.abs(z - middle) - gap)
    under = fold.get("under", 1.)
    if under < 1:
        # Past the end of the lower leaf only the upper one goes on.
        room = np.where(share > under, np.minimum(room, z - middle - gap), room)
    # A cut edge is a little rounded where it meets the room.
    soft = .035
    return np.logaddexp(value / soft, -room / soft) * soft
