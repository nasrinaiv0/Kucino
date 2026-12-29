"""The sides of a food, unrolled from the photograph that shows it close by.

A picture from above cannot show what stands upright: the pleats of a dumpling, the torn edge of
a bread. The owner's close picture of the same dish can. Two lines are read off it by eye, one
along the top of the side and one along its foot. What lies between them is laid out flat.
"""
import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator

import skin

WIDE = 1024


def unrolled(photo, lines, high, turned=0.):
    """The strip between two lines, `high` pixels high. A side that curves away is stretched back.

    `turned` is how far round the side the lines reach, in degrees; 0 is a side seen flat."""
    top, foot = (np.array(line, float) for line in lines)
    left, right = max(top[0, 0], foot[0, 0]), min(top[-1, 0], foot[-1, 0])
    share = np.linspace(0, 1, WIDE)
    if turned:
        half = np.deg2rad(turned / 2)
        share = .5 + np.sin((share - .5) * 2 * half) / np.sin(half) / 2
    across = left + (right - left) * share
    rows = [PchipInterpolator(line[:, 0], line[:, 1])(across) for line in (top, foot)]
    down = np.linspace(0, 1, high)[:, None]
    x = np.repeat(across[None], high, 0).astype(np.float32)
    y = (rows[0] * (1 - down) + rows[1] * down).astype(np.float32)
    return cv2.remap(photo, x, y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def even(strip, reach=110, by=.75, across=.0):
    """Takes the light of that picture out along the strip. The shade from top to foot stays."""
    seen = strip.astype(float)
    light = skin.level(seen)
    wide = cv2.GaussianBlur(light, (0, 0), reach, borderType=cv2.BORDER_REPLICATE)
    rows = wide.mean(1, keepdims=True)
    goal = rows * (1 - across) + wide.mean() * across
    return (seen * ((goal + .06) / (wide + .06))[..., None] ** by).clip(0, 255)


def endless(strip, share=.14):
    """A strip whose right end runs on into its left one, so it can be wound round and round."""
    lap = int(strip.shape[1] * share)
    fade = np.linspace(0, 1, lap)
    fade = (fade * fade * (3 - 2 * fade))[None, :, None]
    body = strip[:, lap:].astype(float).copy()
    body[:, -lap:] = body[:, -lap:] * (1 - fade) + strip[:, :lap] * fade
    return cv2.resize(body, (strip.shape[1], strip.shape[0]), interpolation=cv2.INTER_AREA)


def swell(strip, fine=5, broad=34):
    """How far each spot of a strip stands out, about -1 to 1: folds catch the light, creases do not."""
    light = np.pad(skin.level(strip.astype(float)), ((0, 0), (WIDE // 4,) * 2), mode="wrap")
    field = (skin.smooth(light, fine) - skin.smooth(light, broad))[:, WIDE // 4:-WIDE // 4]
    return (field / max(np.percentile(np.abs(field), 97), 1e-6)).clip(-1.2, 1.2)
