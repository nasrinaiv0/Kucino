"""Turns a lit photograph into the surface of a food: its own colour, grain and shine.

The studio in the app brings its own light, so the light that is already in the photograph is
taken back out as far as it can be: broad shading, and the white spots where a lamp was mirrored.
"""
import cv2
import numpy as np

SIZE = 1024


def smooth(field, reach):
    return cv2.GaussianBlur(field, (0, 0), reach)


def level(picture):
    """How light each spot looks, 0 to 1."""
    return picture @ np.array((.114, .587, .299)) / 255.


def mirrored(field, holes, margin=5, ground=None):
    """What lies beyond the edge of a hole, folded into it: the bed goes on under what lies on it.

    Returns the field, and where the fold found nothing: another piece is there too, or what is
    there lies outside `ground` and belongs to the vessel."""
    solid_ = cv2.dilate(holes.astype(np.uint8), np.ones((margin, margin)))
    deep = cv2.distanceTransform(solid_, cv2.DIST_L2, 5)
    even = smooth(deep, 4)
    x, y = cv2.Sobel(even, cv2.CV_64F, 1, 0, ksize=5), cv2.Sobel(even, cv2.CV_64F, 0, 1, ksize=5)
    long = np.maximum(np.hypot(x, y), 1e-6)
    row, column = np.mgrid[:SIZE, :SIZE].astype(np.float32)
    step = 2 * deep + 1
    to_x, to_y = (column - x / long * step).astype(np.float32), (row - y / long * step).astype(np.float32)
    taken = solid_ if ground is None else np.maximum(solid_, cv2.dilate((~ground).astype(np.uint8), np.ones((13, 13))))
    there = cv2.remap(taken.astype(np.float32), to_x, to_y, cv2.INTER_LINEAR, borderValue=1) > .02
    folded = cv2.remap(field, to_x, to_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    inside = solid_ > 0
    return np.where(inside if field.ndim == 2 else inside[..., None], folded, field), inside & (there | (deep > 60))


def fill(picture, holes, ground, margin, reach=5):
    """Continues the bed under the pieces on it: folded in from the edge, and blended far from it."""
    picture = picture.clip(0, 255).astype(np.uint8)
    if not holes.any():
        return picture
    near, lost = mirrored(picture, holes, margin, ground)
    small = 4
    low = cv2.resize(near, None, fx=1 / small, fy=1 / small, interpolation=cv2.INTER_AREA)
    out = (lost | ~ground).astype(np.uint8)
    gap = cv2.dilate(cv2.resize(out, (SIZE // small,) * 2, interpolation=cv2.INTER_NEAREST), np.ones((5, 5)))
    done = cv2.resize(cv2.inpaint(low, gap, reach, cv2.INPAINT_TELEA), (SIZE, SIZE), interpolation=cv2.INTER_CUBIC)
    share = smooth(lost.astype(float), 3)[..., None].clip(0, 1)
    return (near * (1 - share) + done * share).clip(0, 255).astype(np.uint8)


def plain(picture, away, near, far):
    """A vessel of one glaze: its colour at each distance from the middle, and its own speckle.

    What crosses it in the photograph, such as steam or a long reflection, is left behind."""
    seen = picture.astype(float)
    ring = away.astype(int).clip(0, SIZE)
    tone = np.zeros((SIZE + 1, 3))
    for r in range(int(near), int(far) + 1):
        tone[r] = np.percentile(seen[(ring == r)], 45, axis=0)
    tone[:int(near)], tone[int(far) + 1:] = tone[int(near)], tone[int(far)]
    tone = cv2.GaussianBlur(tone, (1, 0), 0, sigmaY=4, borderType=cv2.BORDER_REPLICATE)
    speck = seen - np.stack([smooth(seen[..., i], 3) for i in range(3)], -1)
    return tone[ring] + speck.clip(-26, 26)


def tile(picture, radius, tone=None, size=256):
    """A square of the vessel's glaze that repeats without a seam, for the side nobody photographed.

    `radius` is where on the photographed wall its speckle is read."""
    seen = picture.astype(np.float32)
    half = size // 2
    r = np.arange(radius - half // 4, radius + half // 4)
    bands = []
    for start in np.linspace(0, 2 * np.pi, 24, endpoint=False):
        a = start + np.arange(half) / radius
        x, y = SIZE / 2 + np.outer(r, np.cos(a)), SIZE / 2 + np.outer(r, np.sin(a))
        bands.append(cv2.remap(seen, x.astype(np.float32), y.astype(np.float32), cv2.INTER_LINEAR).astype(float))
    base = np.median(np.reshape(bands, (-1, 3)), axis=0) if tone is None else np.array(tone, float)
    # The calmest stretch: no reflection, no steam and nothing lying on the rim.
    calm = min(bands, key=lambda band: np.ptp(smooth(band.mean(2), 6)))
    speck = calm - np.stack([smooth(calm[..., i], 5) for i in range(3)], -1)
    speck = np.vstack((speck, speck[::-1]))
    whole = np.vstack((np.hstack((speck, speck[:, ::-1])), np.hstack((speck[::-1], speck[::-1, ::-1]))))
    return (base + whole.clip(-22, 22) * (tone is None)).clip(0, 255)


def unlit(picture, within, broad=.45, shine=.75):
    """Evens out broad light and shadow by the share `broad`, and dulls mirrored lamps by `shine`."""
    seen = picture.astype(float)
    light = level(seen)
    weight = within.astype(float) + 1e-3
    wide = smooth(light * weight, 70) / np.maximum(smooth(weight, 70), 1e-4)
    middle = (light * weight).sum() / weight.sum()
    seen *= ((middle + .12) / (wide + .12))[..., None] ** broad
    # A mirrored lamp is far lighter than what is around it, and nearly without colour.
    light = level(seen)
    near = level(cv2.medianBlur(seen.clip(0, 255).astype(np.uint8), 31).astype(float))
    grey = 1 - np.ptp(seen, axis=2) / np.maximum(seen.max(2), 1)
    spot = np.clip((light - near - .1) / .2, 0, 1) * np.clip((grey - .45) / .3, 0, 1)
    calm = cv2.medianBlur(seen.clip(0, 255).astype(np.uint8), 31).astype(float)
    return seen + (calm * 1.06 - seen) * (smooth(spot, 1.2) * shine)[..., None]


def tinted(picture, tint):
    """Makes red, green and blue lighter or darker by these shares. Black stays black and white stays white.

    The app's light gives food back a little darker and stronger than its photograph. `tint` in
    dishes.json is what was measured to be missing, seen from above."""
    if not tint:
        return picture
    x, by = picture.clip(0, 255) / 255, np.array(tint[::-1], float)
    return 255 * x * by / (1 + (by - 1) * x)


def crisp(picture, by=.45):
    soft = np.stack([smooth(picture[..., i], 1.3) for i in range(3)], -1)
    return (picture + by * (picture - soft)).clip(0, 255)


def grain(tall, picture, relief=1., fine=.35, scale=1.):
    """Bumps too small for the shape: what the photograph measures, and what its light shows.

    `tall` is in pixels of height. Returns a tangent map: red across, green down the picture."""
    light = level(picture.astype(float))
    small = (light - smooth(light, 2.6)) * 3.2 * fine
    bumps = (tall - smooth(tall, 5)) * relief + smooth(small, .6)
    across = cv2.Sobel(bumps, cv2.CV_64F, 1, 0, ksize=3) / 8 * scale
    down = cv2.Sobel(bumps, cv2.CV_64F, 0, 1, ksize=3) / 8 * scale
    normal = np.dstack((-across, -down, np.ones_like(across)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    return normal * 127.5 + 127.5


def shine(rough):
    """A roughness map: glTF reads green."""
    flat = np.full(rough.shape, 255.)
    return np.dstack((flat, rough.clip(.04, 1) * 255, np.zeros_like(rough)))
