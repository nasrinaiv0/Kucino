"""The line of a rim on the photograph, as a plan or marks.json gives it."""
import json

import cv2
import numpy as np


def around(x, y, long, short, turn=0, square=2, count=48):
    """An oval as a line of places on the photograph. `square` 2 is an oval, 4 a rectangle with round corners."""
    at = np.linspace(0, 2 * np.pi, count, endpoint=False)
    side = np.stack([np.sign(wave) * np.abs(wave) ** (2 / square) for wave in (np.cos(at), np.sin(at))], -1)
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    return side * (long, short) @ np.array(((c, s), (-s, c))) + (x, y)


def rim_of(plan, marks, folder=None):
    """The line of a rim that is not round, from marks.json or the plan itself. None for a round one.

    Where see.py could trace the rim on the photograph itself, that line is used instead."""
    if "oval" not in plan and "rim" not in plan and "rim" not in marks:
        return None
    if folder and not plan.get("own_rim") and (folder / "rim.json").exists():
        return json.loads((folder / "rim.json").read_text())
    return around(*plan["oval"]) if "oval" in plan else plan.get("rim", marks.get("rim"))


def without_handles(line, count=96):
    """The oval that a pot has without its handles, which stand out of the traced line."""
    points = np.array(line, np.float32)
    for _ in range(12):
        (x, y), (wide, high), turn = cv2.fitEllipseDirect(points)
        a, c = np.linspace(0, 2 * np.pi, count, endpoint=False), np.radians(turn)
        ring = np.column_stack((np.cos(a) * wide / 2, np.sin(a) * high / 2)) @ np.array(((np.cos(c), np.sin(c)), (-np.sin(c), np.cos(c)))) + (x, y)
        away = np.hypot(*(points - (x, y)).T) - np.hypot(*(ring[np.linalg.norm(points[:, None] - ring[None], axis=2).argmin(1)] - (x, y)).T)
        keep = away < max(np.quantile(away, .9), wide * .004)
        if keep.all() or keep.sum() < 20:
            break
        points = points[keep]
    return ring


def traced(eyes, plan, spare=1.04, count=48):
    """The rim as the outline model sees it: evenly spaced places on the photograph, or None if it is not sure."""
    x, y, r = plan["circle"]
    k = 512 / (r * spare)
    line = rim_of(plan, {})
    line = around(x, y, r, r) if line is None else np.array(line, float)
    line = (line - (x, y)) * k + 512
    guess = cv2.fillPoly(np.zeros((1024, 1024), np.uint8), [line.round().astype(np.int32)], 1) > 0
    middle = line.mean(0)
    best, how = None, .9
    for share in (.94, .9, .97):
        spots = (middle + (line[::6] - middle) * share).clip(2, 1021)
        masks, _ = eyes.ask([*spots.tolist(), middle.tolist()], [1] * (len(spots) + 1))
        for mask in masks:
            lines, _ = cv2.findContours((mask > 0).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            if not lines:
                continue
            whole = cv2.fillPoly(np.zeros((1024, 1024), np.uint8), [max(lines, key=len)], 1) > 0
            alike = (whole & guess).sum() / (whole | guess).sum()
            if alike > how:
                best, how = whole, alike
    if best is None:
        return None
    # A spoon on the rim or its shadow would pull the line, so each stretch follows its neighbours.
    points = max(cv2.findContours(best.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0] + .5
    turn = np.arctan2(*(points - middle)[:, ::-1].T)
    order = np.argsort(turn)
    at = np.linspace(-np.pi, np.pi, 720, endpoint=False)
    far = np.interp(at, turn[order], np.linalg.norm(points - middle, axis=1)[order], period=2 * np.pi)
    waves = np.fft.rfft(far)
    waves[13:] = 0
    calm = np.fft.irfft(waves, 720)
    calm = np.minimum(calm, np.where(np.abs(far - calm) > 6, calm, far + 1)) - 1.5
    # A cup or a shadow beside the rim cannot push it in: a plate is never far from its oval.
    own = np.arctan2(*(line - middle)[:, ::-1].T)
    given = np.interp(at, np.sort(own), np.linalg.norm(line - middle, axis=1)[np.argsort(own)], period=2 * np.pi)
    calm = np.clip(calm, given * .972, given * 1.028)
    ring = middle + np.stack((np.cos(at), np.sin(at)), -1) * calm[:, None]
    return ((ring[::720 // count] - 512) / k + (x, y)).round(1).tolist()


def food_of(plan, spare=1.04):
    """Where on the crop there can be food: inside the rim, a little in from its edge."""
    x, y, r = plan["circle"]
    k = 512 / (r * spare)
    line = rim_of(plan, {})
    if line is None:
        line = around(x, y, r, r)
    inside = cv2.fillPoly(np.zeros((1024, 1024), np.uint8), [((np.array(line) - (x, y)) * k + 512).round().astype(np.int32)], 1)
    return cv2.erode(inside, np.ones((3, 3)), iterations=int(512 / spare * .04)) > 0
